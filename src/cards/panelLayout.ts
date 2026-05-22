import type { CardPanelKey, CardPanelFitMode } from "./types";
import { defaultCardPanelExpandToggles } from "./storage";

export const CARD_PANEL_MIN_HEIGHT = 78;
const PANEL_RESIZER_HEIGHT = 10;

export function cardPanelDesiredHeight(
  panel: CardPanelKey,
  desiredHeights: Record<CardPanelKey, number>,
) {
  return Math.max(CARD_PANEL_MIN_HEIGHT, desiredHeights[panel] ?? CARD_PANEL_MIN_HEIGHT);
}

export function buildNaturalWalkthroughPanelHeights(
  stack: HTMLElement,
  expandedPanels: CardPanelKey[],
  fallback: Record<CardPanelKey, number>,
): Record<CardPanelKey, number> {
  const desired = measureDesiredCardPanelHeights(stack, expandedPanels, fallback);
  const next = { ...fallback };
  for (const panel of expandedPanels) {
    next[panel] = cardPanelDesiredHeight(panel, desired);
  }
  return next;
}

/** 依卡片內容自然高度加總（不受當前視窗高度壓縮）。 */
export function measureWalkthroughStackNaturalHeight(stack: HTMLElement): number {
  let total = 0;

  stack.querySelectorAll<HTMLElement>(".resizable-panel--auto").forEach((panel) => {
    total += Math.ceil(panel.getBoundingClientRect().height);
  });

  stack.querySelectorAll<HTMLElement>("[data-panel-key]").forEach((panel) => {
    total += measureCardPanelNaturalHeight(panel);
  });

  total += stack.querySelectorAll(".panel-resizer").length * PANEL_RESIZER_HEIGHT;

  return total;
}

function measureCardPanelNaturalHeight(panelEl: HTMLElement): number {
  const content = panelEl.firstElementChild as HTMLElement | null;
  if (!content) {
    return Math.max(CARD_PANEL_MIN_HEIGHT, Math.ceil(panelEl.getBoundingClientRect().height));
  }

  const panelStyle = panelEl.style;
  const contentStyle = content.style;
  const previous = {
    panelHeight: panelStyle.height,
    contentHeight: contentStyle.height,
    contentMaxHeight: contentStyle.maxHeight,
    contentOverflow: contentStyle.overflow,
  };

  panelStyle.height = "auto";
  contentStyle.height = "auto";
  contentStyle.maxHeight = "none";
  contentStyle.overflow = "visible";

  const measured = Math.ceil(
    Math.max(
      panelEl.getBoundingClientRect().height,
      panelEl.scrollHeight,
      content.getBoundingClientRect().height,
      content.scrollHeight,
      content.offsetHeight,
    ),
  );

  panelStyle.height = previous.panelHeight;
  contentStyle.height = previous.contentHeight;
  contentStyle.maxHeight = previous.contentMaxHeight;
  contentStyle.overflow = previous.contentOverflow;

  return Math.max(CARD_PANEL_MIN_HEIGHT, measured);
}

export function measureDesiredCardPanelHeights(
  stack: HTMLElement,
  expandedPanels: CardPanelKey[],
  fallback: Record<CardPanelKey, number>,
): Record<CardPanelKey, number> {
  const desired = { ...fallback };
  for (const panel of expandedPanels) {
    const panelEl = stack.querySelector<HTMLElement>(`[data-panel-key="${panel}"]`);
    if (!panelEl) {
      continue;
    }
    desired[panel] = measureCardPanelNaturalHeight(panelEl);
  }
  return desired;
}

function distributeByHeadroom(
  panels: CardPanelKey[],
  heights: Record<CardPanelKey, number>,
  desiredHeights: Record<CardPanelKey, number>,
  extra: number,
) {
  if (extra <= 0 || panels.length === 0) {
    return { heights, remaining: extra, changed: false };
  }

  const headrooms = panels.map((panel) => ({
    panel,
    headroom: Math.max(
      0,
      Math.max(CARD_PANEL_MIN_HEIGHT, desiredHeights[panel] ?? CARD_PANEL_MIN_HEIGHT) -
        heights[panel],
    ),
  }));
  const totalHeadroom = headrooms.reduce((sum, item) => sum + item.headroom, 0);
  if (totalHeadroom <= 0) {
    return { heights, remaining: extra, changed: false };
  }

  const toAllocate = Math.min(extra, totalHeadroom);
  const next = { ...heights };
  let changed = false;
  let allocated = 0;
  const fractions = headrooms.map(({ panel, headroom }) => ({
    panel,
    headroom,
    exact: (headroom / totalHeadroom) * toAllocate,
  }));

  for (const { panel, exact } of fractions) {
    const step = Math.floor(exact);
    if (step > 0) {
      next[panel] += step;
      allocated += step;
      changed = true;
    }
  }

  let remainder = toAllocate - allocated;
  for (const { panel, headroom } of fractions) {
    if (remainder <= 0) {
      break;
    }
    const used = next[panel] - heights[panel];
    if (headroom - used > 0) {
      next[panel] += 1;
      allocated += 1;
      remainder -= 1;
      changed = true;
    }
  }

  return {
    heights: next,
    remaining: extra - allocated,
    changed,
  };
}

function shrinkPanelOverflow(
  expandedPanels: CardPanelKey[],
  heights: Record<CardPanelKey, number>,
  cappedAvailable: number,
  expandToggles: Record<CardPanelKey, boolean>,
) {
  let next = { ...heights };
  let changed = false;
  let overflow =
    expandedPanels.reduce((sum, panel) => sum + next[panel], 0) - cappedAvailable;
  if (overflow <= 0) {
    return { heights: next, changed: false };
  }

  const shrinkPass = (panel: CardPanelKey) => {
    if (overflow <= 0 || isPanelExpandLocked(panel, expandToggles)) {
      return;
    }
    const reducible = next[panel] - CARD_PANEL_MIN_HEIGHT;
    const step = Math.min(reducible, overflow);
    if (step > 0) {
      next[panel] -= step;
      overflow -= step;
      changed = true;
    }
  };

  for (let index = expandedPanels.length - 1; index >= 0; index -= 1) {
    shrinkPass(expandedPanels[index]);
  }
  for (let index = expandedPanels.length - 1; index >= 0 && overflow > 0; index -= 1) {
    shrinkPass(expandedPanels[index]);
  }

  return { heights: next, changed };
}

function distributeTogglePriority(
  expandedPanels: CardPanelKey[],
  desiredHeights: Record<CardPanelKey, number>,
  current: Record<CardPanelKey, number>,
  cappedAvailable: number,
  expandToggles: Record<CardPanelKey, boolean>,
  resetToMinimum: boolean,
) {
  let next = { ...current };
  let changed = false;
  const priorityPanels = expandedPanels.filter((panel) => expandToggles[panel]);
  const normalPanels = expandedPanels.filter((panel) => !expandToggles[panel]);

  if (resetToMinimum) {
    for (const panel of expandedPanels) {
      if (next[panel] !== CARD_PANEL_MIN_HEIGHT) {
        changed = true;
      }
      next[panel] = CARD_PANEL_MIN_HEIGHT;
    }
  }

  let remaining =
    cappedAvailable - expandedPanels.reduce((sum, panel) => sum + next[panel], 0);

  let distribution = distributeByHeadroom(
    priorityPanels,
    next,
    desiredHeights,
    remaining,
  );
  next = distribution.heights;
  remaining = distribution.remaining;
  changed = changed || distribution.changed;

  distribution = distributeByHeadroom(normalPanels, next, desiredHeights, remaining);
  next = distribution.heights;
  changed = changed || distribution.changed;

  const shrunk = shrinkPanelOverflow(
    expandedPanels,
    next,
    cappedAvailable,
    expandToggles,
  );
  return {
    heights: shrunk.heights,
    changed: changed || shrunk.changed,
  };
}

function allocateExpandNewPanel(
  expandedPanels: CardPanelKey[],
  desiredHeights: Record<CardPanelKey, number>,
  cappedAvailable: number,
  current: Record<CardPanelKey, number>,
  newlyExpanded: CardPanelKey,
) {
  let next = { ...current };
  let changed = false;
  const newPanelDesired = cardPanelDesiredHeight(newlyExpanded, desiredHeights);
  let othersTotal = 0;

  for (const panel of expandedPanels) {
    if (panel === newlyExpanded) {
      continue;
    }
    const lockedHeight = Math.max(
      CARD_PANEL_MIN_HEIGHT,
      current[panel] ?? CARD_PANEL_MIN_HEIGHT,
    );
    if (next[panel] !== lockedHeight) {
      changed = true;
    }
    next[panel] = lockedHeight;
    othersTotal += lockedHeight;
  }

  if (othersTotal + CARD_PANEL_MIN_HEIGHT > cappedAvailable) {
    return null;
  }

  const availableForNew = cappedAvailable - othersTotal;
  const newPanelHeight = Math.min(
    newPanelDesired,
    Math.max(CARD_PANEL_MIN_HEIGHT, availableForNew),
  );
  if (next[newlyExpanded] !== newPanelHeight) {
    changed = true;
  }
  next[newlyExpanded] = newPanelHeight;
  return changed ? next : null;
}

export function allocateCardPanelHeights(
  expandedPanels: CardPanelKey[],
  desiredHeights: Record<CardPanelKey, number>,
  availableHeight: number,
  current: Record<CardPanelKey, number>,
  options: {
    mode: CardPanelFitMode;
    newlyExpanded?: CardPanelKey | null;
    expandToggles?: Record<CardPanelKey, boolean>;
  },
): Record<CardPanelKey, number> | null {
  if (expandedPanels.length === 0 || availableHeight <= 0) {
    return null;
  }

  const expandToggles = options.expandToggles ?? defaultCardPanelExpandToggles();
  const minimumTotal = expandedPanels.length * CARD_PANEL_MIN_HEIGHT;
  const cappedAvailable = Math.max(minimumTotal, availableHeight);

  if (
    options.mode === "expand-new" &&
    options.newlyExpanded &&
    expandedPanels.includes(options.newlyExpanded)
  ) {
    const expanded = allocateExpandNewPanel(
      expandedPanels,
      desiredHeights,
      cappedAvailable,
      current,
      options.newlyExpanded,
    );
    if (expanded) {
      return expanded;
    }
  }

  if (options.mode === "preserve") {
    const result = distributeTogglePriority(
      expandedPanels,
      desiredHeights,
      current,
      cappedAvailable,
      expandToggles,
      false,
    );
    return result.changed ? result.heights : null;
  }

  const result = distributeTogglePriority(
    expandedPanels,
    desiredHeights,
    current,
    cappedAvailable,
    expandToggles,
    true,
  );
  return result.changed ? result.heights : null;
}

function isPanelExpandLocked(
  panel: CardPanelKey,
  expandToggles: Record<CardPanelKey, boolean>,
) {
  return expandToggles[panel] === true;
}

export function computeCardSeparatorDragLimits(
  visiblePanels: CardPanelKey[],
  upperPanelIndex: number,
  heights: Record<CardPanelKey, number>,
  desiredHeights: Record<CardPanelKey, number>,
  expandToggles: Record<CardPanelKey, boolean> = defaultCardPanelExpandToggles(),
) {
  const upperPanels = visiblePanels.slice(0, upperPanelIndex + 1).reverse();
  const lowerPanels = visiblePanels.slice(upperPanelIndex + 1);

  const maxGrowAbove = upperPanels.reduce(
    (sum, panel) =>
      isPanelExpandLocked(panel, expandToggles)
        ? sum
        : sum + Math.max(0, desiredHeights[panel] - heights[panel]),
    0,
  );
  const maxShrinkBelow = lowerPanels.reduce(
    (sum, panel) =>
      isPanelExpandLocked(panel, expandToggles)
        ? sum
        : sum + Math.max(0, heights[panel] - CARD_PANEL_MIN_HEIGHT),
    0,
  );
  const maxGrowBelow = lowerPanels.reduce(
    (sum, panel) =>
      isPanelExpandLocked(panel, expandToggles)
        ? sum
        : sum + Math.max(0, desiredHeights[panel] - heights[panel]),
    0,
  );
  const maxShrinkAbove = upperPanels.reduce(
    (sum, panel) =>
      isPanelExpandLocked(panel, expandToggles)
        ? sum
        : sum + Math.max(0, heights[panel] - CARD_PANEL_MIN_HEIGHT),
    0,
  );

  return {
    maxMoveDown: Math.min(maxGrowAbove, maxShrinkBelow),
    maxMoveUp: Math.min(maxGrowBelow, maxShrinkAbove),
  };
}

export function applyCardSeparatorDragDelta(
  visiblePanels: CardPanelKey[],
  upperPanelIndex: number,
  startHeights: Record<CardPanelKey, number>,
  desiredHeights: Record<CardPanelKey, number>,
  delta: number,
  expandToggles: Record<CardPanelKey, boolean> = defaultCardPanelExpandToggles(),
): Record<CardPanelKey, number> {
  const next = { ...startHeights };

  if (delta > 0) {
    let remainingGrow = delta;
    for (const panel of visiblePanels.slice(0, upperPanelIndex + 1).reverse()) {
      if (isPanelExpandLocked(panel, expandToggles)) {
        continue;
      }
      const headroom = Math.max(0, desiredHeights[panel] - next[panel]);
      const step = Math.min(remainingGrow, headroom);
      next[panel] += step;
      remainingGrow -= step;
      if (remainingGrow <= 0) {
        break;
      }
    }

    let remainingShrink = delta - remainingGrow;
    for (const panel of visiblePanels.slice(upperPanelIndex + 1)) {
      if (isPanelExpandLocked(panel, expandToggles)) {
        continue;
      }
      const slack = Math.max(0, next[panel] - CARD_PANEL_MIN_HEIGHT);
      const step = Math.min(remainingShrink, slack);
      next[panel] -= step;
      remainingShrink -= step;
      if (remainingShrink <= 0) {
        break;
      }
    }

    return next;
  }

  if (delta < 0) {
    let remainingShrink = -delta;
    for (const panel of visiblePanels.slice(0, upperPanelIndex + 1).reverse()) {
      if (isPanelExpandLocked(panel, expandToggles)) {
        continue;
      }
      const slack = Math.max(0, next[panel] - CARD_PANEL_MIN_HEIGHT);
      const step = Math.min(remainingShrink, slack);
      next[panel] -= step;
      remainingShrink -= step;
      if (remainingShrink <= 0) {
        break;
      }
    }

    let remainingGrow = -delta - remainingShrink;
    for (const panel of visiblePanels.slice(upperPanelIndex + 1)) {
      if (isPanelExpandLocked(panel, expandToggles)) {
        continue;
      }
      const headroom = Math.max(0, desiredHeights[panel] - next[panel]);
      const step = Math.min(remainingGrow, headroom);
      next[panel] += step;
      remainingGrow -= step;
      if (remainingGrow <= 0) {
        break;
      }
    }
  }

  return next;
}

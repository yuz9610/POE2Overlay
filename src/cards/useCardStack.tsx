import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { onOverlayWindowResized } from "../api/tauri";
import { isCompactModeActive } from "../app/compactWindowMode";
import { scheduleOverlayLayout } from "../app/overlayWindowLayout/schedule";
import { appLog } from "../shared/appLog";
import type { GemReminderConfig } from "../reminders/types";
import type { AreaEvent, BuildInfo, CharacterInfo } from "../types";
import { shouldShowTransitionPanel } from "../utils/buildStage";
import type { CardStackProps } from "./CardStack";
import {
  allocateCardPanelHeights,
  applyCardSeparatorDragDelta,
  buildNaturalWalkthroughPanelHeights,
  computeCardSeparatorDragLimits,
  measureDesiredCardPanelHeights,
} from "./panelLayout";
import { expandedCardPanelExpandToggles } from "./storage";
import {
  loadCardPanelExpandToggles,
  loadCollapsedPanels,
  loadSmartResizeEnabled,
  saveCardPanelExpandToggles,
  saveCollapsedPanels,
  saveSmartResizeEnabled,
} from "./storage";
import {
  DEFAULT_CARD_PANEL_HEIGHTS,
  type CardPanelFitMode,
  type CardPanelKey,
} from "./types";

export interface UseCardStackOptions {
  settingsOpen: boolean;
  walkthroughMode?: boolean;
  walkthroughPreviewGearId?: string;
  profileKey: string;
  isCompact: boolean;
  lastArea: AreaEvent | null;
  buildInfo: BuildInfo | null;
  character: CharacterInfo | null;
  devMode: boolean;
  onLastAreaUpdated?: (area: AreaEvent) => void;
  gemReminderConfigs: GemReminderConfig[];
  collectionTasksRevision: number;
  syncAreaCompletions: () => void;
  devPanelProps: CardStackProps["devPanelProps"];
}

export function useCardStack({
  settingsOpen,
  walkthroughMode = false,
  walkthroughPreviewGearId,
  profileKey,
  isCompact,
  lastArea,
  buildInfo,
  character,
  devMode,
  onLastAreaUpdated,
  gemReminderConfigs,
  collectionTasksRevision,
  syncAreaCompletions,
  devPanelProps,
}: UseCardStackOptions) {
  const { t } = useTranslation();
  const [collapsedPanels, setCollapsedPanels] = useState<CardPanelKey[]>(() =>
    walkthroughMode ? [] : loadCollapsedPanels(),
  );
  const [panelHeights, setPanelHeights] = useState(DEFAULT_CARD_PANEL_HEIGHTS);
  const [panelExpandToggles, setPanelExpandToggles] = useState(
    loadCardPanelExpandToggles,
  );
  const [smartResizeEnabled, setSmartResizeEnabled] = useState(
    loadSmartResizeEnabled,
  );

  const stackRef = useRef<HTMLDivElement | null>(null);
  const pendingExpandPanelRef = useRef<CardPanelKey | null>(null);
  const preserveExpandPanelRef = useRef<CardPanelKey | null>(null);
  const didInitialStackFitRef = useRef(false);

  useEffect(() => {
    if (!walkthroughMode) {
      return;
    }
    setCollapsedPanels([]);
    pendingExpandPanelRef.current = null;
    preserveExpandPanelRef.current = null;
    didInitialStackFitRef.current = false;
  }, [walkthroughMode]);

  const applyWalkthroughNaturalPanelHeights = useCallback(() => {
    const stack = stackRef.current;
    if (!stack || !walkthroughMode) {
      return;
    }
    const expandedPanels = readVisiblePanelKeys();
    if (!expandedPanels.length) {
      return;
    }
    const natural = buildNaturalWalkthroughPanelHeights(
      stack,
      expandedPanels,
      panelHeights,
    );
    setPanelHeights(natural);
  }, [panelHeights, walkthroughMode]);

  const refitForWalkthrough = useCallback(() => {
    if (!walkthroughMode) {
      return;
    }
    setCollapsedPanels([]);
    didInitialStackFitRef.current = true;
    pendingExpandPanelRef.current = null;
    preserveExpandPanelRef.current = null;
    requestAnimationFrame(() => {
      applyWalkthroughNaturalPanelHeights();
      requestAnimationFrame(applyWalkthroughNaturalPanelHeights);
    });
  }, [applyWalkthroughNaturalPanelHeights, walkthroughMode]);
  const fitPanelsToStackRef = useRef<(mode?: CardPanelFitMode) => void>(() => {});
  const smartResizeFrameRef = useRef<number | null>(null);

  const showBuildCards = !settingsOpen && !!lastArea && !!buildInfo;
  const showTransitionCard =
    showBuildCards &&
    !!buildInfo &&
    shouldShowTransitionPanel(buildInfo, character?.level);
  const showCollection = !settingsOpen && !!lastArea;
  const hasStackedPanels = showBuildCards || showCollection;
  const showDevPanel = devMode && !settingsOpen && !walkthroughMode;
  const fillOverlayCard =
    !settingsOpen && !!lastArea && !showDevPanel && !hasStackedPanels;

  const isPanelCollapsed = (panel: CardPanelKey) =>
    collapsedPanels.includes(panel);

  const readVisiblePanelKeys = () => {
    const stack = stackRef.current;
    if (!stack) {
      return [];
    }
    return [...stack.querySelectorAll<HTMLElement>("[data-panel-key]")].map(
      (element) => element.dataset.panelKey as CardPanelKey,
    );
  };

  const getStackAvailableHeight = () => {
    const stack = stackRef.current;
    if (!stack) {
      return 0;
    }

    let collapsedHeight = 0;
    stack.querySelectorAll<HTMLElement>(".resizable-panel--auto").forEach((panel) => {
      collapsedHeight += panel.offsetHeight;
    });

    const resizerCount = stack.querySelectorAll(".panel-resizer").length;
    return stack.clientHeight - collapsedHeight - resizerCount * 10;
  };

  const fitPanelsToStack = (mode: CardPanelFitMode = "auto") => {
    const applyFit = (remeasure: boolean, fitMode: CardPanelFitMode) => {
      const stack = stackRef.current;
      if (!stack) {
        return;
      }

      const expandedPanels = readVisiblePanelKeys();
      if (!expandedPanels.length) {
        return;
      }

      const expandTarget =
        pendingExpandPanelRef.current ?? preserveExpandPanelRef.current;
      const effectiveMode =
        expandTarget && expandedPanels.includes(expandTarget)
          ? "expand-new"
          : fitMode;

      if (expandTarget && !expandedPanels.includes(expandTarget)) {
        if (!remeasure) {
          requestAnimationFrame(() => applyFit(true, fitMode));
        }
        return;
      }

      const available = getStackAvailableHeight();
      const desiredHeights = measureDesiredCardPanelHeights(
        stack,
        expandedPanels,
        panelHeights,
      );

      setPanelHeights((current) => {
        const fitted = allocateCardPanelHeights(
          expandedPanels,
          desiredHeights,
          available,
          current,
          {
            mode: effectiveMode,
            newlyExpanded: expandTarget,
            expandToggles: panelExpandToggles,
          },
        );
        const next = fitted ?? current;
        if (expandTarget && expandedPanels.includes(expandTarget)) {
          pendingExpandPanelRef.current = null;
          if (!remeasure) {
            preserveExpandPanelRef.current = expandTarget;
            requestAnimationFrame(() => applyFit(true, fitMode));
          } else {
            preserveExpandPanelRef.current = null;
          }
        } else if (fitted && !remeasure && effectiveMode === "auto") {
          requestAnimationFrame(() => applyFit(true, fitMode));
        }
        return next;
      });
    };

    applyFit(false, mode);
  };

  fitPanelsToStackRef.current = fitPanelsToStack;

  const compactLayoutLocked = isCompact || isCompactModeActive();

  const refitExpandedPanels = useCallback(() => {
    requestAnimationFrame(() => {
      fitPanelsToStackRef.current("preserve");
    });
  }, []);

  const scheduleSmartResize = useCallback(() => {
    if (smartResizeFrameRef.current !== null) {
      return;
    }

    smartResizeFrameRef.current = requestAnimationFrame(() => {
      smartResizeFrameRef.current = null;
      if (compactLayoutLocked) {
        fitPanelsToStackRef.current("auto");
        return;
      }
      if (smartResizeEnabled) {
        scheduleOverlayLayout({
          mode: settingsOpen ? "overlay-settings" : "overlay",
          reason: "smart-resize",
          smartWindowResize: true,
          stackRoot: stackRef.current,
          settingsOpen,
          onApplied: () => fitPanelsToStackRef.current("auto"),
        });
        return;
      }
      fitPanelsToStackRef.current("auto");
    });
  }, [compactLayoutLocked, settingsOpen, smartResizeEnabled]);

  const togglePanelExpand = (panel: CardPanelKey) => {
    setPanelExpandToggles((current) => {
      const next = { ...current, [panel]: !current[panel] };
      saveCardPanelExpandToggles(next);
      return next;
    });
    requestAnimationFrame(() => {
      fitPanelsToStackRef.current("auto");
    });
  };

  const persistCollapsedPanels = useCallback(
    (panels: CardPanelKey[]) => {
      if (!walkthroughMode) {
        saveCollapsedPanels(panels);
      }
    },
    [walkthroughMode],
  );

  const disableSmartResize = useCallback(() => {
    setSmartResizeEnabled((enabled) => {
      if (!enabled) {
        return false;
      }
      saveSmartResizeEnabled(false);
      return false;
    });
  }, []);

  const onManualWindowResizeStart = useCallback(() => {
    disableSmartResize();
  }, [disableSmartResize]);

  const collapsePanel = (panel: CardPanelKey) => {
    setCollapsedPanels((current) => {
      if (current.includes(panel)) {
        return current;
      }
      const next = [...current, panel];
      persistCollapsedPanels(next);
      return next;
    });
  };

  const expandPanel = (panel: CardPanelKey) => {
    pendingExpandPanelRef.current = panel;
    setCollapsedPanels((current) => {
      const next = current.filter((item) => item !== panel);
      persistCollapsedPanels(next);
      return next;
    });
  };

  const collapseCollectionForSettings = () => {
    setCollapsedPanels((current) => {
      if (current.includes("collection")) {
        return current;
      }
      const next: CardPanelKey[] = [...current, "collection"];
      persistCollapsedPanels(next);
      return next;
    });
  };

  const panelStyle = (panel: CardPanelKey): CSSProperties => ({
    flex: "0 0 auto",
    height: panelHeights[panel],
  });

  const nextPanelAfterArea = (): CardPanelKey | null => {
    if (showBuildCards) {
      return "equipment";
    }
    if (showCollection && !isPanelCollapsed("collection")) {
      return "collection";
    }
    return null;
  };

  const nextPanelAfterPassives = (): CardPanelKey | null => {
    if (showTransitionCard) {
      return "transition";
    }
    if (showCollection && !isPanelCollapsed("collection")) {
      return "collection";
    }
    return null;
  };

  const nextPanelAfterTransition = (): CardPanelKey | null =>
    showCollection && !isPanelCollapsed("collection") ? "collection" : null;

  const lastExpandedPanelKey = (() => {
    const panels: CardPanelKey[] = [];
    if (!settingsOpen && lastArea && !isPanelCollapsed("area")) {
      panels.push("area");
    }
    if (showBuildCards && !isPanelCollapsed("equipment")) {
      panels.push("equipment");
    }
    if (showBuildCards && !isPanelCollapsed("skills")) {
      panels.push("skills");
    }
    if (showBuildCards && !isPanelCollapsed("passives")) {
      panels.push("passives");
    }
    if (showTransitionCard && !isPanelCollapsed("transition")) {
      panels.push("transition");
    }
    if (showCollection && !isPanelCollapsed("collection")) {
      panels.push("collection");
    }
    return panels.at(-1) ?? null;
  })();

  const startPanelResize = (
    upperPanel: CardPanelKey,
    _lowerPanel: CardPanelKey,
    event: MouseEvent<HTMLDivElement>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const stack = stackRef.current;
    if (!stack) {
      return;
    }

    setSmartResizeEnabled(false);
    saveSmartResizeEnabled(false);

    const startY = event.clientY;
    const heightsAtStart = panelHeights;
    const visiblePanels = readVisiblePanelKeys();
    const upperPanelIndex = visiblePanels.indexOf(upperPanel);
    if (upperPanelIndex < 0) {
      return;
    }

    const desiredHeights = measureDesiredCardPanelHeights(
      stack,
      visiblePanels,
      heightsAtStart,
    );
    const { maxMoveDown, maxMoveUp } = computeCardSeparatorDragLimits(
      visiblePanels,
      upperPanelIndex,
      heightsAtStart,
      desiredHeights,
      panelExpandToggles,
    );

    const onMouseMove = (moveEvent: globalThis.MouseEvent) => {
      const rawDelta = moveEvent.clientY - startY;
      const clampedDelta = Math.min(maxMoveDown, Math.max(-maxMoveUp, rawDelta));
      setPanelHeights(
        applyCardSeparatorDragDelta(
          visiblePanels,
          upperPanelIndex,
          heightsAtStart,
          desiredHeights,
          clampedDelta,
          panelExpandToggles,
        ),
      );
    };

    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      document.body.classList.remove("is-panel-resizing");
    };

    document.body.classList.add("is-panel-resizing");
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  const panelSeparator = (
    upperPanel: CardPanelKey,
    lowerPanel: CardPanelKey | null,
  ): ReactNode =>
    lowerPanel &&
    (!isPanelCollapsed(upperPanel) || !isPanelCollapsed(lowerPanel)) ? (
      <div
        className="panel-resizer"
        onMouseDown={(event) => startPanelResize(upperPanel, lowerPanel, event)}
        role="separator"
        aria-orientation="horizontal"
        title={t("cards.panelResizerTitle")}
      />
    ) : null;

  const toggleSmartResize = () => {
    setSmartResizeEnabled((enabled) => {
      const next = !enabled;
      appLog.info("overlay-ui-cards", "smart-resize.toggle", { enabled: next });
      saveSmartResizeEnabled(next);
      if (next) {
        scheduleOverlayLayout({
          mode: settingsOpen ? "overlay-settings" : "overlay",
          reason: "smart-resize-enabled",
          smartWindowResize: true,
          stackRoot: stackRef.current,
          settingsOpen,
          onApplied: () => fitPanelsToStackRef.current("auto"),
        });
      }
      return next;
    });
  };

  useEffect(() => {
    if (compactLayoutLocked || settingsOpen) {
      return;
    }

    let disposed = false;
    let unlisten: (() => void) | undefined;

    void onOverlayWindowResized(() => {
        if (!disposed && !walkthroughMode) {
          fitPanelsToStackRef.current("preserve");
        }
      })
      .then((dispose) => {
        if (disposed) {
          dispose();
        } else {
          unlisten = dispose;
        }
      });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [isCompact, settingsOpen, walkthroughMode]);

  useLayoutEffect(() => {
    if (compactLayoutLocked || settingsOpen || walkthroughMode) {
      return;
    }
    fitPanelsToStackRef.current("auto");
  }, [devMode, isCompact, settingsOpen, walkthroughMode]);

  useLayoutEffect(() => {
    if (compactLayoutLocked || settingsOpen || walkthroughMode) {
      return;
    }
    if (pendingExpandPanelRef.current ?? preserveExpandPanelRef.current) {
      fitPanelsToStackRef.current("auto");
      return;
    }
    fitPanelsToStackRef.current("preserve");
  }, [isCompact, settingsOpen, collapsedPanels, walkthroughMode]);

  useLayoutEffect(() => {
    if (compactLayoutLocked || settingsOpen || walkthroughMode) {
      return;
    }
    if (!lastArea) {
      didInitialStackFitRef.current = false;
      return;
    }
    if (!didInitialStackFitRef.current) {
      didInitialStackFitRef.current = true;
      fitPanelsToStackRef.current("auto");
    }
  }, [isCompact, settingsOpen, lastArea, walkthroughMode]);

  useEffect(() => {
    if (compactLayoutLocked || settingsOpen || walkthroughMode || !smartResizeEnabled) {
      return;
    }

    const stack = stackRef.current;
    if (!stack) {
      return;
    }

    const resizeObserver = new ResizeObserver(scheduleSmartResize);
    const observedElements = new Set<Element>();

    const observeElement = (element: Element | null | undefined) => {
      if (!element || observedElements.has(element)) {
        return;
      }
      resizeObserver.observe(element);
      observedElements.add(element);
    };

    const observePanelContent = () => {
      observeElement(stack);
      stack
        .querySelectorAll<HTMLElement>("[data-panel-key], .resizable-panel--auto")
        .forEach((panel) => {
          observeElement(panel.firstElementChild ?? panel);
        });
    };

    const mutationObserver = new MutationObserver(() => {
      observePanelContent();
      scheduleSmartResize();
    });

    observePanelContent();
    mutationObserver.observe(stack, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      if (smartResizeFrameRef.current !== null) {
        cancelAnimationFrame(smartResizeFrameRef.current);
        smartResizeFrameRef.current = null;
      }
    };
  }, [
    isCompact,
    scheduleSmartResize,
    settingsOpen,
    smartResizeEnabled,
    showBuildCards,
    showCollection,
    showDevPanel,
    walkthroughMode,
  ]);

  const effectivePanelExpandToggles = walkthroughMode
    ? expandedCardPanelExpandToggles()
    : panelExpandToggles;

  const cardStackProps: CardStackProps = {
    stackRef,
    fillOverlayCard,
    lastArea,
    buildInfo,
    character,
    profileKey,
    showBuildCards,
    showTransitionCard,
    showCollection,
    isPanelCollapsed,
    panelStyle,
    panelExpandToggles: effectivePanelExpandToggles,
    expandPanel,
    collapsePanel,
    togglePanelExpand,
    nextPanelAfterArea,
    nextPanelAfterPassives,
    nextPanelAfterTransition,
    lastExpandedPanelKey,
    panelSeparator,
    gemReminderConfigs,
    collectionTasksRevision,
    syncAreaCompletions,
    refitExpandedPanels,
    walkthroughPreviewGearId: walkthroughMode
      ? walkthroughPreviewGearId
      : undefined,
    walkthroughMaxCollectionTasks: walkthroughMode ? 3 : undefined,
    showDevPanel,
    devPanelProps: showDevPanel ? devPanelProps : null,
    devMode,
    onLastAreaUpdated,
  };

  return {
    cardStackProps,
    smartResizeEnabled,
    toggleSmartResize,
    onManualWindowResizeStart,
    collapseCollectionForSettings,
    refitForWalkthrough,
    applyWalkthroughNaturalPanelHeights,
  };
}

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent,
} from "react";
import { appLog } from "../../src/shared/appLog";

/** Pixels the pointer must move before a press becomes a drag (clicks stay clicks). */
const DRAG_THRESHOLD_PX = 5;

/**
 * Reorder `list` so the item at `fromIndex` moves to `toIndex`. Pure;
 * returns a new array. Returns the original reference when the move would
 * be a no-op (same index, or either index out of bounds), so callers can
 * cheaply diff via reference identity.
 */
export function moveItem<T>(
  list: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] | readonly T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    fromIndex >= list.length ||
    toIndex < 0 ||
    toIndex >= list.length
  ) {
    return list;
  }
  const next = list.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

interface PendingPointer<E extends HTMLElement> {
  index: number;
  pointerId: number;
  startX: number;
  startY: number;
  element: E;
}

interface UseDragReorderResult<E extends HTMLElement> {
  /** Index of the row currently being dragged (for the visual cue). */
  dragIndex: number | null;
  /** Index the dragged row would land on if released now. */
  dropTargetIndex: number | null;
  /**
   * Returns the pointer reorder props to spread on the draggable container
   * at `index`. The caller decides which element gets the spread (the whole
   * card row, or a dedicated handle).
   */
  getDragHandleProps: (index: number) => {
    draggable: false;
    "data-drag-reorder-context": string;
    "data-drag-reorder-index": number;
    onDragStart: (event: DragEvent<E>) => void;
    onPointerDown: (event: PointerEvent<E>) => void;
    onPointerMove: (event: PointerEvent<E>) => void;
    onPointerUp: (event: PointerEvent<E>) => void;
    onPointerCancel: (event: PointerEvent<E>) => void;
  };
  /**
   * Returns the DnD props to spread on the CONTAINER that wraps all the
   * draggable items.
   */
  getContainerProps: () => {
    "data-drag-reorder-container": string;
  };
  /** Inline transform that makes the dragged item follow the pointer. */
  getDragStyle: (index: number) => CSSProperties | undefined;
}

/**
 * Pointer-based reorder hook for vertical / horizontal card lists.
 * Avoids HTML5 DnD (broken dragover/drop in Tauri WebView2).
 *
 * When `debugContext` is set, lifecycle events are written to `bd_manager.log`
 * at **info** (`pointerdown`, `drag.start`, `pointerover.first`, `pointerup`,
 * `pointercancel`) and **debug** (hit-test detail). Set `POE2OVERLAY_LOG=debug`
 * for move sampling.
 */
export function useDragReorder<T, E extends HTMLElement = HTMLElement>(
  items: readonly T[],
  onChange: (next: T[]) => void,
  debugContext?: string,
): UseDragReorderResult<E> {
  const dragIndexRef = useRef<number | null>(null);
  const pendingRef = useRef<PendingPointer<E> | null>(null);
  const dragSourceRef = useRef<E | null>(null);
  const lastHoveredRef = useRef<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const dragStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const [pointerPoint, setPointerPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const lastLoggedOverRef = useRef<number | null>(null);
  const contextIdRef = useRef(
    `drag-reorder-${Math.random().toString(36).slice(2)}`,
  );
  const pendingWindowCleanupRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      pendingWindowCleanupRef.current?.();
      pendingWindowCleanupRef.current = null;
    },
    [],
  );

  const logInfo = (event: string, payload: Record<string, unknown>) => {
    if (!debugContext) {
      return;
    }
    appLog.info("bd-ui-dnd", event, {
      context: debugContext,
      contextId: contextIdRef.current,
      itemsLength: items.length,
      ...payload,
    });
  };

  const logDebug = (event: string, payload: Record<string, unknown>) => {
    if (!debugContext) {
      return;
    }
    appLog.debug("bd-ui-dnd", event, {
      context: debugContext,
      contextId: contextIdRef.current,
      itemsLength: items.length,
      ...payload,
    });
  };

  const clearDragSourceHitTesting = () => {
    const source = dragSourceRef.current;
    if (!source) {
      return;
    }
    source.style.pointerEvents = "";
    dragSourceRef.current = null;
  };

  const clearPendingWindowListeners = () => {
    pendingWindowCleanupRef.current?.();
    pendingWindowCleanupRef.current = null;
  };

  const reset = () => {
    clearPendingWindowListeners();
    dragIndexRef.current = null;
    pendingRef.current = null;
    lastHoveredRef.current = null;
    lastLoggedOverRef.current = null;
    dragStartPointRef.current = null;
    clearDragSourceHitTesting();
    setDragIndex(null);
    setDropTargetIndex(null);
    setPointerPoint(null);
  };

  const releaseCapture = (element: E, pointerId: number) => {
    if (element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  };

  const hitTestDetail = (clientX: number, clientY: number) => {
    const stack =
      typeof document.elementsFromPoint === "function"
        ? document.elementsFromPoint(clientX, clientY)
        : [document.elementFromPoint(clientX, clientY)].filter(
            (node): node is Element => node !== null,
          );
    const top = stack[0] as HTMLElement | undefined;
    return {
      topTag: top?.tagName ?? null,
      topClass: top?.className ?? null,
      stackLength: stack.length,
    };
  };

  const targetIndexFromPoint = (clientX: number, clientY: number) => {
    const excludeIndex = dragIndexRef.current;
    const stack =
      typeof document.elementsFromPoint === "function"
        ? document.elementsFromPoint(clientX, clientY)
        : [document.elementFromPoint(clientX, clientY)].filter(
            (node): node is Element => node !== null,
          );

    for (const node of stack) {
      const target = node.closest(
        `[data-drag-reorder-context="${contextIdRef.current}"]`,
      ) as HTMLElement | null;
      if (!target) {
        continue;
      }
      const rawIndex = target.dataset.dragReorderIndex;
      if (rawIndex === undefined) {
        continue;
      }
      const index = Number(rawIndex);
      if (!Number.isInteger(index) || index < 0 || index >= items.length) {
        continue;
      }
      if (excludeIndex !== null && index === excludeIndex && stack.length > 1) {
        continue;
      }
      return index;
    }
    return null;
  };

  const updateHoverTarget = (event: PointerEvent<E>) => {
    if (dragIndexRef.current === null) {
      return;
    }
    const index = targetIndexFromPoint(event.clientX, event.clientY);
    if (index === null) {
      logDebug("pointerover.miss", {
        fromIndex: dragIndexRef.current,
        ...hitTestDetail(event.clientX, event.clientY),
      });
      return;
    }
    lastHoveredRef.current = index;
    setDropTargetIndex((prev) => (prev === index ? prev : index));
    if (lastLoggedOverRef.current !== index) {
      lastLoggedOverRef.current = index;
      logInfo("pointerover.first", {
        fromIndex: dragIndexRef.current,
        overIndex: index,
      });
    }
  };

  const tryActivatePendingDrag = (event: {
    pointerId: number;
    clientX: number;
    clientY: number;
    preventDefault?: () => void;
  }) => {
    const pending = pendingRef.current;
    if (!pending || dragIndexRef.current !== null) {
      return false;
    }
    if (pointerDistance(pending, event) < DRAG_THRESHOLD_PX) {
      return false;
    }
    clearPendingWindowListeners();
    pendingRef.current = null;
    beginDrag(pending, event as unknown as PointerEvent<E>);
    return true;
  };

  const finishPendingClick = (event: { clientX: number; clientY: number }) => {
    const pending = pendingRef.current;
    if (!pending || dragIndexRef.current !== null) {
      return;
    }
    clearPendingWindowListeners();
    pendingRef.current = null;
    logInfo("pointerup.click", {
      fromIndex: pending.index,
      movedPx: pointerDistance(pending, event),
    });
  };

  const beginDrag = (pending: PendingPointer<E>, event: PointerEvent<E>) => {
    const { index, element, pointerId } = pending;
    event.preventDefault?.();
    if (!element.hasPointerCapture(pointerId)) {
      element.setPointerCapture(pointerId);
    }
    dragIndexRef.current = index;
    lastHoveredRef.current = index;
    lastLoggedOverRef.current = null;
    dragStartPointRef.current = { x: event.clientX, y: event.clientY };
    setPointerPoint({ x: event.clientX, y: event.clientY });
    dragSourceRef.current = element;
    element.style.pointerEvents = "none";
    setDragIndex(index);
    setDropTargetIndex(index);
    logInfo("drag.start", {
      fromIndex: index,
      pointerId: event.pointerId,
      deltaPx: Math.hypot(
        event.clientX - pending.startX,
        event.clientY - pending.startY,
      ),
      targetTagName: (event.target as HTMLElement | null)?.tagName ?? null,
      targetClassName:
        (event.target as HTMLElement | null)?.className ?? null,
    });
  };

  const pointerDistance = (
    pending: PendingPointer<E>,
    event: { clientX: number; clientY: number },
  ) => Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);

  const getDragHandleProps = (index: number) => ({
    draggable: false as const,
    "data-drag-reorder-context": contextIdRef.current,
    "data-drag-reorder-index": index,
    onDragStart: (event: DragEvent<E>) => {
      event.preventDefault();
    },
    onPointerDown: (event: PointerEvent<E>) => {
      if (!event.isPrimary || event.button !== 0) {
        return;
      }
      if (dragIndexRef.current !== null || pendingRef.current !== null) {
        return;
      }
      // No capture / preventDefault yet — keeps clicks on nested buttons working
      // until movement crosses DRAG_THRESHOLD_PX (see beginDrag).
      pendingRef.current = {
        index,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        element: event.currentTarget,
      };
      logInfo("pointerdown", {
        fromIndex: index,
        pointerId: event.pointerId,
        targetTagName: (event.target as HTMLElement | null)?.tagName ?? null,
        targetClassName:
          (event.target as HTMLElement | null)?.className ?? null,
      });

      const onWindowPointerMove = (windowEvent: globalThis.PointerEvent) => {
        if (windowEvent.pointerId !== event.pointerId) {
          return;
        }
        if (tryActivatePendingDrag(windowEvent)) {
          if (dragIndexRef.current !== null) {
            setPointerPoint({ x: windowEvent.clientX, y: windowEvent.clientY });
            updateHoverTarget(windowEvent as unknown as PointerEvent<E>);
          }
          return;
        }
      };
      const onWindowPointerEnd = (windowEvent: globalThis.PointerEvent) => {
        if (windowEvent.pointerId !== event.pointerId) {
          return;
        }
        if (dragIndexRef.current !== null) {
          return;
        }
        finishPendingClick(windowEvent);
      };
      window.addEventListener("pointermove", onWindowPointerMove);
      window.addEventListener("pointerup", onWindowPointerEnd);
      window.addEventListener("pointercancel", onWindowPointerEnd);
      pendingWindowCleanupRef.current = () => {
        window.removeEventListener("pointermove", onWindowPointerMove);
        window.removeEventListener("pointerup", onWindowPointerEnd);
        window.removeEventListener("pointercancel", onWindowPointerEnd);
      };
    },
    onPointerMove: (event: PointerEvent<E>) => {
      if (tryActivatePendingDrag(event)) {
        // fall through to active drag handling
      }
      if (dragIndexRef.current === null) {
        return;
      }
      event.preventDefault();
      setPointerPoint({ x: event.clientX, y: event.clientY });
      updateHoverTarget(event);
    },
    onPointerUp: (event: PointerEvent<E>) => {
      if (pendingRef.current && dragIndexRef.current === null) {
        finishPendingClick(event);
        return;
      }
      if (dragIndexRef.current === null) {
        return;
      }
      event.preventDefault();
      const fromIndex = dragIndexRef.current;
      const pointIndex = targetIndexFromPoint(event.clientX, event.clientY);
      const lastHovered = lastHoveredRef.current;
      const toIndex = pointIndex ?? lastHovered ?? fromIndex;
      const hitDetail = hitTestDetail(event.clientX, event.clientY);
      releaseCapture(event.currentTarget, event.pointerId);
      reset();
      const next = moveItem(items, fromIndex, toIndex);
      const applied = next !== items;
      logInfo("pointerup", {
        fromIndex,
        toIndex,
        pointIndex,
        lastHovered,
        applied,
        ...hitDetail,
      });
      if (!applied) {
        logInfo("pointerup.noop", {
          fromIndex,
          toIndex,
          pointIndex,
          lastHovered,
          reason: fromIndex === toIndex ? "same slot" : "moveItem rejected",
        });
      }
      if (applied) {
        onChange(next as T[]);
      }
    },
    onPointerCancel: (event: PointerEvent<E>) => {
      const pending = pendingRef.current;
      if (pending) {
        clearPendingWindowListeners();
        pendingRef.current = null;
        logInfo("pointercancel.pending", { fromIndex: pending.index });
        return;
      }
      if (dragIndexRef.current === null) {
        return;
      }
      logInfo("pointercancel", {
        fromIndex: dragIndexRef.current,
        lastHovered: lastHoveredRef.current,
      });
      releaseCapture(event.currentTarget, event.pointerId);
      reset();
    },
  });

  const getContainerProps = () => ({
    "data-drag-reorder-container": contextIdRef.current,
  });

  const getDragStyle = (index: number): CSSProperties | undefined => {
    if (dragIndex !== index || !dragStartPointRef.current || !pointerPoint) {
      return undefined;
    }
    return {
      transform: `translate(${pointerPoint.x - dragStartPointRef.current.x}px, ${
        pointerPoint.y - dragStartPointRef.current.y
      }px)`,
      zIndex: 20,
    };
  };

  return {
    dragIndex,
    dropTargetIndex,
    getDragHandleProps,
    getContainerProps,
    getDragStyle,
  };
};

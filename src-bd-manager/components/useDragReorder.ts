import {
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type PointerEvent,
} from "react";
import { appLog } from "../../src/shared/appLog";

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
   * draggable items. Two purposes:
   *
   * 1. Keeps the cursor as "move" (instead of the "forbidden" symbol)
   *    when the user drags over the gaps between items — the chip-level
   *    `onDragOver` only fires while the cursor is inside a chip's box,
   *    and the chain's flex `gap` leaves bare strips where it doesn't.
   * 2. Treats a drop in such a gap as a drop on the **last hovered**
   *    item (tracked across chip dragovers) so the reorder still applies
   *    when the user releases in the gap, instead of being silently
   *    dropped on the floor.
   */
  getContainerProps: () => {
    "data-drag-reorder-container": string;
  };
  /** Inline transform that makes the dragged item follow the pointer. */
  getDragStyle: (index: number) => CSSProperties | undefined;
}

/**
 * Pointer-based reorder hook for vertical / horizontal card lists.
 * Behaviour notes:
 *
 * 1. This intentionally avoids HTML5 native drag-and-drop. In Tauri /
 *    WebView2 we observed `dragstart` and `dragend` firing for affix chips,
 *    but no `dragover` / `drop` events reaching either the chip, the chain,
 *    or a document capture listener. Pointer capture keeps the interaction
 *    inside React's normal pointer event path.
 *
 * 2. The current target is resolved with `document.elementFromPoint()` and
 *    `data-drag-reorder-*` attributes, so it works across flex gaps and
 *    with pointer capture still held by the source element.
 *
 * 3. When `debugContext` is set, each phase emits a structured
 *    `bd-ui-dnd` log line (target `bd-ui-dnd`, events `pointerdown`,
 *    `pointerover.first`, `pointerup`, `pointercancel`).
 */
export function useDragReorder<T, E extends HTMLElement = HTMLElement>(
  items: readonly T[],
  onChange: (next: T[]) => void,
  debugContext?: string,
): UseDragReorderResult<E> {
  const dragIndexRef = useRef<number | null>(null);
  // Last chip the cursor moved over during the current drag. Updated by
  // the chip-level `onDragOver` and consulted by the container-level
  // `onDrop` so a release in the gap area still reorders to the last
  // hovered chip (instead of being silently dropped on the floor).
  const lastHoveredRef = useRef<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const dragStartPointRef = useRef<{ x: number; y: number } | null>(null);
  const [pointerPoint, setPointerPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  // Track the last hovered target index so `dragover` only logs once per
  // (drag, target) pair instead of on every mousemove (Chromium fires
  // dragover many times per second while the cursor sits on a target).
  const lastLoggedOverRef = useRef<number | null>(null);
  const contextIdRef = useRef(
    `drag-reorder-${Math.random().toString(36).slice(2)}`,
  );

  const log = (event: string, payload: Record<string, unknown>) => {
    if (!debugContext) {
      return;
    }
    appLog.debug("bd-ui-dnd", event, {
      context: debugContext,
      itemsLength: items.length,
      ...payload,
    });
  };

  const reset = () => {
    dragIndexRef.current = null;
    lastHoveredRef.current = null;
    lastLoggedOverRef.current = null;
    dragStartPointRef.current = null;
    setDragIndex(null);
    setDropTargetIndex(null);
    setPointerPoint(null);
  };

  const targetIndexFromPoint = (clientX: number, clientY: number) => {
    const pointElement = document.elementFromPoint(clientX, clientY);
    const target = pointElement?.closest(
      `[data-drag-reorder-context="${contextIdRef.current}"]`,
    ) as HTMLElement | null;
    if (!target) {
      return null;
    }
    const rawIndex = target.dataset.dragReorderIndex;
    if (rawIndex === undefined) {
      return null;
    }
    const index = Number(rawIndex);
    return Number.isInteger(index) ? index : null;
  };

  const updateHoverTarget = (event: PointerEvent<E>) => {
    if (dragIndexRef.current === null) {
      return;
    }
    const index = targetIndexFromPoint(event.clientX, event.clientY);
    if (index === null || index < 0 || index >= items.length) {
      return;
    }
    lastHoveredRef.current = index;
    if (dropTargetIndex !== index) {
      setDropTargetIndex(index);
    }
    if (lastLoggedOverRef.current !== index) {
      lastLoggedOverRef.current = index;
      log("pointerover.first", {
        fromIndex: dragIndexRef.current,
        overIndex: index,
      });
    }
  };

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
      event.preventDefault();
      dragIndexRef.current = index;
      lastHoveredRef.current = index;
      lastLoggedOverRef.current = null;
      dragStartPointRef.current = { x: event.clientX, y: event.clientY };
      setPointerPoint({ x: event.clientX, y: event.clientY });
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragIndex(index);
      setDropTargetIndex(index);
      log("pointerdown", {
        fromIndex: index,
        pointerId: event.pointerId,
        targetTagName: (event.target as HTMLElement | null)?.tagName ?? null,
        targetClassName:
          (event.target as HTMLElement | null)?.className ?? null,
      });
    },
    onPointerMove: (event: PointerEvent<E>) => {
      if (dragIndexRef.current === null) {
        return;
      }
      event.preventDefault();
      setPointerPoint({ x: event.clientX, y: event.clientY });
      updateHoverTarget(event);
    },
    onPointerUp: (event: PointerEvent<E>) => {
      if (dragIndexRef.current === null) {
        return;
      }
      event.preventDefault();
      const fromIndex = dragIndexRef.current;
      const pointIndex = targetIndexFromPoint(event.clientX, event.clientY);
      const toIndex = pointIndex ?? lastHoveredRef.current ?? fromIndex;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      reset();
      const next = moveItem(items, fromIndex, toIndex);
      const applied = next !== items;
      log("pointerup", {
        fromIndex,
        toIndex,
        applied,
      });
      if (applied) {
        onChange(next as T[]);
      }
    },
    onPointerCancel: (event: PointerEvent<E>) => {
      if (dragIndexRef.current === null) {
        return;
      }
      log("pointercancel", {
        fromIndex: dragIndexRef.current,
        lastHovered: lastHoveredRef.current,
      });
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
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
}

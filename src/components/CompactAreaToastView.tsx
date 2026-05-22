import { forwardRef, type CSSProperties } from "react";
import type { FloatingHintPlacement } from "../app/floatingHintLayout";

export interface CompactAreaToastData {
  key: string;
  area: string;
  areaLevel?: number | null;
  hint: string;
  extraHint: string;
}

interface Props {
  toast: CompactAreaToastData;
  placement?: FloatingHintPlacement;
  maxWidth?: number;
  maxHeight?: number;
  measure?: boolean;
}

export const CompactAreaToastView = forwardRef<HTMLDivElement, Props>(
  function CompactAreaToastView(
    { toast, placement = "bottom-right", maxWidth, maxHeight, measure = false },
    ref,
  ) {
    const className = [
      "compact-area-toast",
      `compact-area-toast--${placement}`,
      measure ? "compact-area-toast--measure" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div
        ref={ref}
        className={className}
        role={measure ? undefined : "status"}
        aria-live={measure ? undefined : "polite"}
        style={
          {
            maxWidth: maxWidth ? `${maxWidth}px` : undefined,
            maxHeight: maxHeight ? `${maxHeight}px` : undefined,
          } satisfies CSSProperties
        }
      >
        <div className="compact-area-toast__header">
          <span className="compact-area-toast__area">{toast.area}</span>
          {toast.areaLevel != null && (
            <span className="compact-area-toast__level">Lv {toast.areaLevel}</span>
          )}
        </div>
        {toast.hint ? (
          <p className="compact-area-toast__hint">{toast.hint}</p>
        ) : null}
        {toast.extraHint ? (
          <p className="compact-area-toast__hint compact-area-toast__hint--build">
            {toast.extraHint}
          </p>
        ) : null}
      </div>
    );
  },
);

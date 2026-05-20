import type { TransitionGemLine } from "../../utils/buildTransition";
import { skillPartClassName } from "./skillPartClassName";

function formatPartLabel(part: TransitionGemLine["parts"][number]) {
  return part.count > 1 ? `${part.label}×${part.count}` : part.label;
}

export function TransitionGemLines({
  prefix,
  lines,
}: {
  prefix: string;
  lines: TransitionGemLine[];
}) {
  if (!lines.length) {
    return null;
  }

  return (
    <>
      {lines.map((line) => {
        const isSpiritLine = line.parts.every((part) => part.spirit);
        return (
        <p
          key={`${prefix}-${line.level}`}
          className={
            isSpiritLine
              ? "build-card__transition-line build-card__skill-link build-card__skill-link--spirit"
              : "build-card__transition-line build-card__skill-link"
          }
        >
          <span className="build-card__transition-line-label">
            {prefix}lv{line.level} × {line.count}
          </span>
          <strong>
            {line.parts.map((part, index) => (
              <span key={`${part.label}-${index}`}>
                {index > 0 && "、"}
                <span className={skillPartClassName(part)}>{formatPartLabel(part)}</span>
              </span>
            ))}
          </strong>
        </p>
        );
      })}
    </>
  );
}

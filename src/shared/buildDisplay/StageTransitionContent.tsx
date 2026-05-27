import type { BuildStageTransition } from "../../types";
import type { GemIndex } from "../../utils/gemIndex";
import {
  BuildStageAttributesSummary,
  parseAttributeTotalsString,
} from "../../utils/buildDisplay";
import { transitionHasDisplayContent } from "../../utils/stageSkillTransition";

export interface StageTransitionContentProps {
  transition: BuildStageTransition | null;
  gemIndex: GemIndex | null;
  supportsPrefix: string;
  skillsPrefix: string;
  spiritsPrefix: string;
  attributesLabel?: string;
  lineClassName?: string;
  labelClassName?: string;
  chainClassName?: string;
  chipClassName?: string;
  attributesClassName?: string;
}

function formatAttributeFallback(
  value: ReturnType<typeof parseAttributeTotalsString>,
  fallback: string,
) {
  if (!value?.attributes) {
    return fallback;
  }
  return `${value.attributes.strength}-${value.attributes.dexterity}-${value.attributes.intelligence}`;
}

function TransitionCategoryBlock({
  prefix,
  buckets,
  gemIndex,
  lineClassName,
  labelClassName,
  chainClassName,
  chipClassName,
}: {
  prefix: string;
  buckets: BuildStageTransition["supports"];
  gemIndex: GemIndex;
  lineClassName: string;
  labelClassName: string;
  chainClassName: string;
  chipClassName: string;
}) {
  if (!buckets.length) {
    return null;
  }
  return (
    <>
      {buckets.map((bucket) => (
        <p key={`${prefix}-lv${bucket.level}`} className={lineClassName}>
          <span className={labelClassName}>
            {prefix}lv{bucket.level}:
          </span>
          <span className={chainClassName}>
            {bucket.gemRefs.map((slug, index) => (
              <span key={`${slug}-${index}`} className={chipClassName}>
                {index > 0 ? "、" : null}
                {gemIndex.getDisplayName(slug)}
              </span>
            ))}
          </span>
        </p>
      ))}
    </>
  );
}

/** Read-only transition body (BD Manager summary + Overlay card). */
export function StageTransitionContent({
  transition,
  gemIndex,
  supportsPrefix,
  skillsPrefix,
  spiritsPrefix,
  attributesLabel,
  lineClassName = "build-card__transition-line build-card__skill-link",
  labelClassName = "build-card__transition-line-label",
  chainClassName = "build-card__transition-line-content",
  chipClassName = "",
  attributesClassName = lineClassName,
}: StageTransitionContentProps) {
  if (!gemIndex || !transition || !transitionHasDisplayContent(transition)) {
    return null;
  }

  const fromTotals = transition.attributes
    ? parseAttributeTotalsString(transition.attributes.from)
    : null;
  const toTotals = transition.attributes
    ? parseAttributeTotalsString(transition.attributes.to)
    : null;

  return (
    <>
      {transition.attributes ? (
        <p className={attributesClassName}>
          {attributesLabel ? (
            <span className={labelClassName}>{attributesLabel}</span>
          ) : null}
          <span className={chainClassName}>
            {fromTotals ? (
              <BuildStageAttributesSummary
                attributes={fromTotals.attributes}
                reservationSpirit={fromTotals.reservationSpirit}
                extraReservationSpirit={fromTotals.extraReservationSpirit}
              />
            ) : (
              formatAttributeFallback(fromTotals ?? undefined, transition.attributes.from)
            )}
            <span aria-hidden="true">{" → "}</span>
            {toTotals ? (
              <BuildStageAttributesSummary
                attributes={toTotals.attributes}
                reservationSpirit={toTotals.reservationSpirit}
                extraReservationSpirit={toTotals.extraReservationSpirit}
              />
            ) : (
              formatAttributeFallback(toTotals ?? undefined, transition.attributes.to)
            )}
            {transition.attributes.delta ? (
              <span>{` (${transition.attributes.delta})`}</span>
            ) : null}
          </span>
        </p>
      ) : null}
      <TransitionCategoryBlock
        prefix={supportsPrefix}
        buckets={transition.supports}
        gemIndex={gemIndex}
        lineClassName={lineClassName}
        labelClassName={labelClassName}
        chainClassName={chainClassName}
        chipClassName={chipClassName}
      />
      <TransitionCategoryBlock
        prefix={skillsPrefix}
        buckets={transition.skills}
        gemIndex={gemIndex}
        lineClassName={lineClassName}
        labelClassName={labelClassName}
        chainClassName={chainClassName}
        chipClassName={chipClassName}
      />
      <TransitionCategoryBlock
        prefix={spiritsPrefix}
        buckets={transition.spirits}
        gemIndex={gemIndex}
        lineClassName={lineClassName}
        labelClassName={labelClassName}
        chainClassName={chainClassName}
        chipClassName={chipClassName}
      />
    </>
  );
}

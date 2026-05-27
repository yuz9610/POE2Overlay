import { useTranslation } from "react-i18next";
import type { BuildStageTransition } from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import { parseAttributeTotalsString } from "../src/utils/buildDisplay";
import {
  transitionHasDisplayContent,
  updateTransitionBucketGemRefs,
  type BuildStageTransitionKind,
} from "../src/utils/stageSkillTransition";
import { appLog } from "../src/shared/appLog";
import { useDragReorder } from "./components/useDragReorder";

interface StageSkillTransitionSectionProps {
  transition: BuildStageTransition | null;
  gemIndex: GemIndex | null;
  onTransitionChange: (transition: BuildStageTransition) => void;
}

export function StageSkillTransitionSection({
  transition,
  gemIndex,
  onTransitionChange,
}: StageSkillTransitionSectionProps) {
  const { t } = useTranslation();

  if (!gemIndex) {
    return (
      <div className="bd-skill-transition">
        <p className="bd-skill-transition-empty">{t("skills.transitionLoading")}</p>
      </div>
    );
  }

  if (!transition || !transitionHasDisplayContent(transition)) {
    return (
      <div className="bd-skill-transition">
        <p className="bd-skill-transition-empty">{t("skills.transitionEmpty")}</p>
      </div>
    );
  }

  const fromTotals = transition.attributes
    ? parseAttributeTotalsString(transition.attributes.from)
    : null;
  const toTotals = transition.attributes
    ? parseAttributeTotalsString(transition.attributes.to)
    : null;
  const formatTotals = (value: typeof fromTotals, fallback: string) => {
    if (!value?.attributes) {
      return fallback;
    }
    return `${value.attributes.strength}-${value.attributes.dexterity}-${value.attributes.intelligence}`;
  };

  const handleBucketReorder = (
    kind: BuildStageTransitionKind,
    level: number,
    gemRefs: string[],
  ) => {
    appLog.info("bd-ui-dnd", "transition.reorder", {
      kind,
      level,
      gemRefs,
    });
    onTransitionChange(
      updateTransitionBucketGemRefs(transition, kind, level, gemRefs),
    );
  };

  return (
    <div className="bd-skill-transition">
      <p className="bd-skill-transition-title">{t("skills.transitionTitle")}</p>
      {transition.attributes ? (
        <p className="bd-skill-transition-attrs">
          {t("skills.transitionAttributes")}{" "}
          {formatTotals(fromTotals, transition.attributes.from)}
          {" -> "}
          {formatTotals(toTotals, transition.attributes.to)}
          {" ("}
          {transition.attributes.delta}
          {")"}
        </p>
      ) : null}
      <TransitionCategoryBlock
        prefix={t("skills.transitionSupportsPrefix")}
        buckets={transition.supports}
        gemIndex={gemIndex}
        onBucketReorder={(level, gemRefs) =>
          handleBucketReorder("supports", level, gemRefs)
        }
      />
      <TransitionCategoryBlock
        prefix={t("skills.transitionSkillsPrefix")}
        buckets={transition.skills}
        gemIndex={gemIndex}
        onBucketReorder={(level, gemRefs) =>
          handleBucketReorder("skills", level, gemRefs)
        }
      />
      <TransitionCategoryBlock
        prefix={t("skills.transitionSpiritsPrefix")}
        buckets={transition.spirits}
        gemIndex={gemIndex}
        onBucketReorder={(level, gemRefs) =>
          handleBucketReorder("spirits", level, gemRefs)
        }
      />
    </div>
  );
}

function TransitionCategoryBlock({
  prefix,
  buckets,
  gemIndex,
  onBucketReorder,
}: {
  prefix: string;
  buckets: BuildStageTransition["supports"];
  gemIndex: GemIndex;
  onBucketReorder: (level: number, gemRefs: string[]) => void;
}) {
  if (buckets.length === 0) {
    return null;
  }
  return (
    <div className="bd-skill-transition-category">
      {buckets.map((bucket) => (
        <TransitionLevelBucket
          key={`${prefix}-lv${bucket.level}`}
          prefix={prefix}
          level={bucket.level}
          gemRefs={bucket.gemRefs}
          gemIndex={gemIndex}
          onReorder={(gemRefs) => onBucketReorder(bucket.level, gemRefs)}
        />
      ))}
    </div>
  );
}

function TransitionLevelBucket({
  prefix,
  level,
  gemRefs,
  gemIndex,
  onReorder,
}: {
  prefix: string;
  level: number;
  gemRefs: string[];
  gemIndex: GemIndex;
  onReorder: (gemRefs: string[]) => void;
}) {
  const {
    dragIndex,
    dropTargetIndex,
    getDragHandleProps,
    getContainerProps,
    getDragStyle,
  } = useDragReorder<string, HTMLDivElement>(gemRefs, onReorder, "transition-gem");

  const dragging = dragIndex !== null;
  const containerProps = getContainerProps();

  return (
    <div className="bd-skill-transition-group">
      <span className="bd-skill-transition-prefix">
        {prefix}lv{level}:
      </span>
      <div
        className={
          dragging
            ? "bd-skill-transition-chain bd-skill-transition-chain--dragging"
            : "bd-skill-transition-chain"
        }
        {...containerProps}
      >
        {gemRefs.map((slug, index) => {
          const isDragging = dragIndex === index;
          const isDropTarget =
            dragIndex !== null && dropTargetIndex === index && dragIndex !== index;
          return (
            <div
              key={`${slug}-${index}`}
              className={[
                "bd-skill-transition-chip",
                isDragging ? "bd-skill-transition-chip--dragging" : "",
                isDropTarget ? "bd-skill-transition-chip--drop-target" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              {...getDragHandleProps(index)}
              style={getDragStyle(index)}
              aria-grabbed={isDragging}
            >
              <span className="bd-skill-transition-chip-label">
                {gemIndex.getDisplayName(slug)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

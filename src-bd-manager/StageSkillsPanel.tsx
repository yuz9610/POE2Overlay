import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildInfo, BuildSkillLinkEntry } from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import {
  emptyStageForTransition,
  isStructuredStageTransition,
  resolveStageTransition,
} from "../src/utils/stageSkillTransition";
import { skillLinkSummaryLabel } from "./gemPickerOptions";
import { SkillLinkEditForm } from "./SkillLinkCard";
import { SkillAttributeRequirements } from "./SkillAttributeRequirements";
import { StageSkillTransitionSection } from "./StageSkillTransitionSection";
import { useConversionPrefixClass } from "./ConversionDiagnosticsContext";
import { partsFromEntry } from "./skillLinkUtils";

interface StageSkillsPanelProps {
  build: BuildInfo;
  stageIndex: number;
  gemIndex: GemIndex | null;
  onChange: (build: BuildInfo) => void;
}

export function StageSkillsPanel({
  build,
  stageIndex,
  gemIndex,
  onChange,
}: StageSkillsPanelProps) {
  const { t } = useTranslation();
  const stage = build.stages[stageIndex];
  const [selectedLinkIndex, setSelectedLinkIndex] = useState(-1);

  const fromStage = useMemo(() => {
    if (stageIndex > 0) {
      return build.stages[stageIndex - 1];
    }
    return emptyStageForTransition();
  }, [build.stages, stageIndex]);

  useEffect(() => {
    setSelectedLinkIndex(-1);
  }, [stageIndex, stage?.id]);

  useEffect(() => {
    if (!stage) {
      return;
    }
    const firstVisible = stage.skillLinks.findIndex(
      (entry) => partsFromEntry(entry).length > 0,
    );
    if (selectedLinkIndex < 0 && firstVisible >= 0) {
      setSelectedLinkIndex(firstVisible);
    }
    if (selectedLinkIndex >= stage.skillLinks.length) {
      setSelectedLinkIndex(Math.max(0, stage.skillLinks.length - 1));
    }
  }, [stage, selectedLinkIndex]);

  const displayTransition = useMemo(() => {
    if (!gemIndex || !stage) {
      return null;
    }
    return resolveStageTransition(fromStage, stage, stage.transition, gemIndex);
  }, [fromStage, gemIndex, stage, stage?.skillLinks, stage?.transition]);

  if (!stage) {
    return null;
  }

  const commitStage = (nextStage: typeof stage) => {
    const stages = [...build.stages];
    stages[stageIndex] = nextStage;
    onChange({ ...build, stages });
  };

  const updateStageWithTransitionSync = (nextStage: typeof stage) => {
    if (!gemIndex) {
      commitStage(nextStage);
      return;
    }
    const transition = resolveStageTransition(
      fromStage,
      nextStage,
      isStructuredStageTransition(nextStage.transition)
        ? nextStage.transition
        : stage.transition,
      gemIndex,
    );
    commitStage({ ...nextStage, transition });
  };

  const updateSkillLink = (
    linkIndex: number,
    entry: BuildSkillLinkEntry,
  ) => {
    const skillLinks = [...stage.skillLinks];
    skillLinks[linkIndex] = entry;
    updateStageWithTransitionSync({ ...stage, skillLinks });
  };

  const updateMainSkillRefs = (mainSkillRefs: string[]) => {
    updateStageWithTransitionSync({ ...stage, mainSkillRefs });
  };

  const addSkillLink = () => {
    const nextIndex = stage.skillLinks.length;
    updateStageWithTransitionSync({
      ...stage,
      skillLinks: [...stage.skillLinks, { gemRefs: [] }],
    });
    setSelectedLinkIndex(nextIndex);
  };

  const removeSkillLink = (linkIndex: number) => {
    const nextLinks = stage.skillLinks.filter((_, index) => index !== linkIndex);
    updateStageWithTransitionSync({ ...stage, skillLinks: nextLinks });
    if (nextLinks.length === 0) {
      setSelectedLinkIndex(-1);
      return;
    }
    if (linkIndex < selectedLinkIndex) {
      setSelectedLinkIndex(selectedLinkIndex - 1);
    } else if (linkIndex === selectedLinkIndex) {
      setSelectedLinkIndex(Math.min(linkIndex, nextLinks.length - 1));
    }
  };

  const handleTransitionChange = (
    transition: NonNullable<typeof displayTransition>,
  ) => {
    commitStage({ ...stage, transition });
  };

  const selectedEntry =
    selectedLinkIndex >= 0 ? stage.skillLinks[selectedLinkIndex] : undefined;

  return (
    <section className="bd-stage-module bd-stage-module--skills">
      <h3 className="bd-stage-module-title">{t("skills.moduleTitle")}</h3>

      <SkillAttributeRequirements
        gemIndex={gemIndex}
        skillLinks={stage.skillLinks}
      />

      <StageSkillTransitionSection
        transition={displayTransition}
        gemIndex={gemIndex}
        onTransitionChange={handleTransitionChange}
      />

      <div className="bd-skill-link-selector">
        {stage.skillLinks.map((entry, linkIndex) => {
          const hasContent = partsFromEntry(entry).length > 0;
          if (!hasContent && linkIndex !== selectedLinkIndex) {
            return null;
          }
          return (
            <SkillLinkTabButton
              key={`skill-link-tab-${linkIndex}`}
              stageIndex={stageIndex}
              linkIndex={linkIndex}
              active={linkIndex === selectedLinkIndex}
              label={skillLinkSummaryLabel(gemIndex, entry, t)}
              onSelect={() => setSelectedLinkIndex(linkIndex)}
            />
          );
        })}
        <button
          type="button"
          className="bd-skill-link-tab bd-btn-add"
          onClick={addSkillLink}
        >
          {t("skills.addSkillLink")}
        </button>
      </div>

      {selectedEntry !== undefined ? (
        <div className="bd-skill-link-detail">
          <SkillLinkEditForm
            entry={selectedEntry}
            gemIndex={gemIndex}
            stageIndex={stageIndex}
            linkIndex={selectedLinkIndex}
            mainSkillRefs={stage.mainSkillRefs ?? []}
            onMainSkillRefsChange={updateMainSkillRefs}
            onDraftChange={(entry) => updateSkillLink(selectedLinkIndex, entry)}
          />
          <div className="bd-skill-link-detail-actions">
            <button
              type="button"
              className="bd-btn-delete"
              onClick={() => removeSkillLink(selectedLinkIndex)}
            >
              {t("skills.deleteLink")}
            </button>
          </div>
        </div>
      ) : (
        <p className="bd-stage-module-empty">{t("skills.skillLinksEmpty")}</p>
      )}
    </section>
  );
}

function SkillLinkTabButton({
  stageIndex,
  linkIndex,
  active,
  label,
  onSelect,
}: {
  stageIndex: number;
  linkIndex: number;
  active: boolean;
  label: string;
  onSelect: () => void;
}) {
  const prefix = `stages[${stageIndex}].skillLinks[${linkIndex}]`;
  const issueClass = useConversionPrefixClass(prefix);
  return (
    <button
      type="button"
      className={[
        active ? "bd-skill-link-tab bd-skill-link-tab--active" : "bd-skill-link-tab",
        issueClass,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={onSelect}
    >
      {label}
    </button>
  );
}

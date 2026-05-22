import { useEffect, useState } from "react";
import type { BuildInfo, BuildSkillLinkEntry } from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import { skillLinkSummaryLabel } from "./gemPickerOptions";
import { SkillLinkEditForm } from "./SkillLinkCard";
import { SkillAttributeRequirements } from "./SkillAttributeRequirements";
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
  const stage = build.stages[stageIndex];
  const [selectedLinkIndex, setSelectedLinkIndex] = useState(-1);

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

  if (!stage) {
    return null;
  }

  const updateStage = (nextStage: typeof stage) => {
    const stages = [...build.stages];
    stages[stageIndex] = nextStage;
    onChange({ ...build, stages });
  };

  const updateSkillLink = (
    linkIndex: number,
    entry: BuildSkillLinkEntry,
  ) => {
    const skillLinks = [...stage.skillLinks];
    skillLinks[linkIndex] = entry;
    updateStage({ ...stage, skillLinks });
  };

  const updateMainSkills = (mainSkills: string[]) => {
    updateStage({ ...stage, mainSkills });
  };

  const addSkillLink = () => {
    const nextIndex = stage.skillLinks.length;
    updateStage({
      ...stage,
      skillLinks: [...stage.skillLinks, ""],
    });
    setSelectedLinkIndex(nextIndex);
  };

  const removeSkillLink = (linkIndex: number) => {
    const nextLinks = stage.skillLinks.filter((_, index) => index !== linkIndex);
    updateStage({ ...stage, skillLinks: nextLinks });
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

  const selectedEntry =
    selectedLinkIndex >= 0 ? stage.skillLinks[selectedLinkIndex] : undefined;

  return (
    <section className="bd-stage-module bd-stage-module--skills">
      <h3 className="bd-stage-module-title">技能</h3>

      <SkillAttributeRequirements
        gemIndex={gemIndex}
        skillLinks={stage.skillLinks}
      />

      <div className="bd-skill-link-selector">
        {stage.skillLinks.map((entry, linkIndex) => {
          const hasContent = partsFromEntry(entry).length > 0;
          if (!hasContent && linkIndex !== selectedLinkIndex) {
            return null;
          }
          return (
            <button
              key={`skill-link-tab-${linkIndex}`}
              type="button"
              className={
                linkIndex === selectedLinkIndex
                  ? "bd-skill-link-tab bd-skill-link-tab--active"
                  : "bd-skill-link-tab"
              }
              onClick={() => setSelectedLinkIndex(linkIndex)}
            >
              {skillLinkSummaryLabel(gemIndex, entry)}
            </button>
          );
        })}
        <button
          type="button"
          className="bd-skill-link-tab bd-btn-add"
          onClick={addSkillLink}
        >
          添加新技能連結
        </button>
      </div>

      {selectedEntry !== undefined ? (
        <div className="bd-skill-link-detail">
          <SkillLinkEditForm
            entry={selectedEntry}
            gemIndex={gemIndex}
            mainSkills={stage.mainSkills ?? []}
            onMainSkillsChange={updateMainSkills}
            onDraftChange={(entry) => updateSkillLink(selectedLinkIndex, entry)}
          />
          <div className="bd-skill-link-detail-actions">
            <button
              type="button"
              className="bd-btn-delete"
              onClick={() => removeSkillLink(selectedLinkIndex)}
            >
              刪除此連結
            </button>
          </div>
        </div>
      ) : (
        <p className="bd-stage-module-empty">尚未設定技能連結。</p>
      )}
    </section>
  );
}

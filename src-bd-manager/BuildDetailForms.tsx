import { useState } from "react";
import type {
  AreaCatalogEntrySummary,
  BuildExtraHint,
  BuildInfo,
  BuildStage,
  GearCatalogSummary,
} from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import {
  BUILD_ASCENDANCY_OPTIONS,
  BUILD_CLASS_OPTIONS,
  BUILD_LANGUAGE_OPTIONS,
} from "./characterOptions";
import { EditableMultiSelectField } from "./components/EditableMultiSelectField";
import { TabBar } from "./components/TabBar";
import { StageGearPanel } from "./StageGearPanel";
import { StagePassivesPanel } from "./StagePassivesPanel";
import { StageSkillsPanel } from "./StageSkillsPanel";

interface BuildMetadataFormProps {
  draft: BuildInfo;
  onChange: (draft: BuildInfo) => void;
}

export function BuildMetadataForm({ draft, onChange }: BuildMetadataFormProps) {
  const source = draft.source ?? {
    site: "",
    author: "",
    url: "",
    updatedAt: "",
  };
  const character = draft.character ?? { classes: [], ascendancies: [] };

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">基本資訊</h2>
      <div className="bd-detail-grid">
        <label className="bd-field">
          <span>名稱</span>
          <input
            type="text"
            value={draft.name}
            onChange={(event) =>
              onChange({ ...draft, name: event.target.value })
            }
          />
        </label>
        <label className="bd-field">
          <span>ID（唯讀）</span>
          <input type="text" value={draft.id} readOnly />
        </label>
        <label className="bd-field">
          <span>語言</span>
          <select
            value={draft.language || "zh-TW"}
            onChange={(event) =>
              onChange({ ...draft, language: event.target.value })
            }
          >
            {BUILD_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>遊戲版本（唯讀）</span>
          <input type="text" value={draft.gameVersion} readOnly />
        </label>
        <label className="bd-field bd-field--wide">
          <span>標籤（逗號分隔）</span>
          <input
            type="text"
            value={draft.tags.join("，")}
            onChange={(event) =>
              onChange({
                ...draft,
                tags: event.target.value
                  .split(/[,，]/)
                  .map((tag) => tag.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
        <label className="bd-field bd-field--wide">
          <span>概述</span>
          <textarea
            rows={2}
            value={draft.overview}
            onChange={(event) =>
              onChange({ ...draft, overview: event.target.value })
            }
          />
        </label>
        <label className="bd-field">
          <span>來源網站</span>
          <input
            type="text"
            value={source.site}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...source, site: event.target.value },
              })
            }
          />
        </label>
        <label className="bd-field">
          <span>作者</span>
          <input
            type="text"
            value={source.author}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...source, author: event.target.value },
              })
            }
          />
        </label>
        <label className="bd-field bd-field--wide">
          <span>URL</span>
          <input
            type="text"
            value={source.url}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...source, url: event.target.value },
              })
            }
          />
        </label>
        <label className="bd-field">
          <span>更新日期</span>
          <input
            type="text"
            value={source.updatedAt}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...source, updatedAt: event.target.value },
              })
            }
          />
        </label>
        <div className="bd-field bd-field--wide">
          <EditableMultiSelectField
            label="職業"
            selected={character.classes}
            options={BUILD_CLASS_OPTIONS.map((value) => ({
              value,
              label: value,
            }))}
            onChange={(classes) =>
              onChange({
                ...draft,
                character: { ...character, classes },
              })
            }
            placeholder="搜尋職業…"
            emptyLabel="（未選職業）"
          />
        </div>
        <div className="bd-field bd-field--wide">
          <EditableMultiSelectField
            label="昇華"
            selected={character.ascendancies}
            options={BUILD_ASCENDANCY_OPTIONS.map((value) => ({
              value,
              label: value,
            }))}
            onChange={(ascendancies) =>
              onChange({
                ...draft,
                character: { ...character, ascendancies },
              })
            }
            placeholder="搜尋昇華…"
            emptyLabel="（未選昇華）"
          />
        </div>
      </div>
    </section>
  );
}

interface BuildStagesSectionProps {
  draft: BuildInfo;
  gemIndex: GemIndex | null;
  gearCatalog: GearCatalogSummary | null;
  onChange: (draft: BuildInfo) => void;
}

export function BuildStagesSection({
  draft,
  gemIndex,
  gearCatalog,
  onChange,
}: BuildStagesSectionProps) {
  const [activeStageId, setActiveStageId] = useState(
    () => draft.stages[0]?.id ?? "",
  );

  const activeIndex = draft.stages.findIndex((stage) => stage.id === activeStageId);
  const stageIndex = activeIndex >= 0 ? activeIndex : 0;
  const stage = draft.stages[stageIndex];

  const updateStage = (index: number, nextStage: BuildStage) => {
    const stages = [...draft.stages];
    stages[index] = nextStage;
    onChange({ ...draft, stages });
  };

  if (draft.stages.length === 0) {
    return (
      <section className="bd-detail-section">
        <h2 className="bd-detail-section-title">階段（stages）</h2>
        <p className="bd-area-panel-empty">此 build 沒有 stages。</p>
      </section>
    );
  }

  const activeId = stage?.id ?? draft.stages[0].id;

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">階段（stages）</h2>
      <TabBar
        tabs={draft.stages.map((item) => ({
          id: item.id,
          label: item.label || item.id,
        }))}
        activeId={activeId}
        onChange={setActiveStageId}
      />
      {stage && (
        <article className="bd-stage-card">
          <div className="bd-detail-grid">
            <label className="bd-field">
              <span>標籤</span>
              <input
                type="text"
                value={stage.label}
                onChange={(event) =>
                  updateStage(stageIndex, {
                    ...stage,
                    label: event.target.value,
                  })
                }
              />
            </label>
            <label className="bd-field">
              <span>等級範圍</span>
              <input
                type="text"
                value={stage.levelRange.join("–")}
                onChange={(event) => {
                  const parts = event.target.value
                    .split(/[-–—]/)
                    .map((value) => Number.parseInt(value.trim(), 10))
                    .filter((value) => Number.isFinite(value));
                  updateStage(stageIndex, {
                    ...stage,
                    levelRange:
                      parts.length >= 2 ? [parts[0], parts[1]] : stage.levelRange,
                  });
                }}
              />
            </label>
          </div>

          <StageSkillsPanel
            build={draft}
            stageIndex={stageIndex}
            gemIndex={gemIndex}
            onChange={onChange}
          />

          <StageGearPanel
            build={draft}
            stageIndex={stageIndex}
            gearCatalog={gearCatalog}
            onChange={onChange}
          />

          <StagePassivesPanel />
        </article>
      )}
    </section>
  );
}

interface BuildExtraHintsSectionProps {
  draft: BuildInfo;
  areasByName: Map<string, AreaCatalogEntrySummary> | null;
  onChange: (draft: BuildInfo) => void;
}

export function BuildExtraHintsSection({
  draft,
  areasByName,
  onChange,
}: BuildExtraHintsSectionProps) {
  const updateHint = (index: number, hint: BuildExtraHint) => {
    const extraHints = [...draft.extraHints];
    extraHints[index] = hint;
    onChange({ ...draft, extraHints });
  };

  const addHint = () => {
    onChange({
      ...draft,
      extraHints: [...draft.extraHints, { name: "", hint: "" }],
    });
  };

  const removeHint = (index: number) => {
    onChange({
      ...draft,
      extraHints: draft.extraHints.filter((_, hintIndex) => hintIndex !== index),
    });
  };

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">區域額外提示（extraHints）</h2>
      {draft.extraHints.length > 0 && (
        <div className="bd-extra-hints-row bd-extra-hints-row--header">
          <span>區域名稱</span>
          <span>額外提示</span>
          <span className="bd-extra-hints-actions-heading" aria-hidden="true" />
        </div>
      )}
      {draft.extraHints.map((hint, index) => {
        const inCatalog = areasByName?.has(hint.name.trim()) ?? true;
        return (
          <div key={`extra-hint-${index}`} className="bd-extra-hints-row">
            <div className="bd-extra-hint-name">
              <input
                type="text"
                className="bd-extra-hint-input"
                list="bd-area-name-list"
                placeholder="區域名稱"
                value={hint.name}
                onChange={(event) =>
                  updateHint(index, { ...hint, name: event.target.value })
                }
              />
              {!inCatalog && hint.name.trim() && (
                <span className="bd-field-warning">
                  不在 areas catalog 中
                </span>
              )}
            </div>
            <input
              type="text"
              className="bd-extra-hint-input bd-extra-hint-text"
              placeholder="額外提示"
              value={hint.hint}
              onChange={(event) =>
                updateHint(index, { ...hint, hint: event.target.value })
              }
            />
            <button
              type="button"
              className="bd-btn-delete bd-extra-hint-delete"
              onClick={() => removeHint(index)}
            >
              刪除
            </button>
          </div>
        );
      })}
      <button type="button" className="bd-btn-add" onClick={addHint}>
        新增 extraHint
      </button>
    </section>
  );
}

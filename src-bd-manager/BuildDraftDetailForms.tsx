import { useState } from "react";
import type { BuildDraft, BuildDraftStage } from "../src/types";
import { TabBar } from "./components/TabBar";
import { WEAPON_SET_OPTIONS, type WeaponSetChoice } from "./characterOptions";

const DRAFT_LANGUAGE_OPTIONS = [
  { value: "zh-CN", label: "中文（简体）" },
  { value: "zh-TW", label: "中文（繁體）" },
  { value: "en", label: "English" },
  { value: "mixed", label: "混合（mixed）" },
] as const;

interface BuildDraftMetadataFormProps {
  draft: BuildDraft;
  onChange: (draft: BuildDraft) => void;
}

export function BuildDraftMetadataForm({
  draft,
  onChange,
}: BuildDraftMetadataFormProps) {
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
          <span>攻略語言</span>
          <select
            value={draft.language}
            onChange={(event) =>
              onChange({ ...draft, language: event.target.value })
            }
          >
            {DRAFT_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>遊戲版本</span>
          <input
            type="text"
            value={draft.gameVersion}
            onChange={(event) =>
              onChange({ ...draft, gameVersion: event.target.value })
            }
          />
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
            value={draft.source.site}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...draft.source, site: event.target.value },
              })
            }
          />
        </label>
        <label className="bd-field">
          <span>作者</span>
          <input
            type="text"
            value={draft.source.author}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...draft.source, author: event.target.value },
              })
            }
          />
        </label>
        <label className="bd-field bd-field--wide">
          <span>來源 URL</span>
          <input
            type="text"
            value={draft.source.url}
            onChange={(event) =>
              onChange({
                ...draft,
                source: { ...draft.source, url: event.target.value },
              })
            }
          />
        </label>
        <label className="bd-field">
          <span>職業（逗號分隔）</span>
          <input
            type="text"
            value={character.classes.join("，")}
            onChange={(event) =>
              onChange({
                ...draft,
                character: {
                  ...character,
                  classes: event.target.value
                    .split(/[,，]/)
                    .map((value) => value.trim())
                    .filter(Boolean),
                },
              })
            }
          />
        </label>
        <label className="bd-field">
          <span>Draft 狀態</span>
          <input
            type="text"
            value={draft.draft.status}
            onChange={(event) =>
              onChange({
                ...draft,
                draft: { ...draft.draft, status: event.target.value },
              })
            }
          />
        </label>
      </div>
    </section>
  );
}

interface BuildDraftStagesSectionProps {
  draft: BuildDraft;
  onChange: (draft: BuildDraft) => void;
}

export function BuildDraftStagesSection({
  draft,
  onChange,
}: BuildDraftStagesSectionProps) {
  const [activeStageId, setActiveStageId] = useState(draft.stages[0]?.id ?? "");
  const activeStage =
    draft.stages.find((stage) => stage.id === activeStageId) ?? draft.stages[0];

  const updateStage = (stageId: string, updater: (stage: BuildDraftStage) => BuildDraftStage) => {
    onChange({
      ...draft,
      stages: draft.stages.map((stage) =>
        stage.id === stageId ? updater(stage) : stage,
      ),
    });
  };

  if (!activeStage) {
    return null;
  }

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">等級階段</h2>
      <TabBar
        tabs={draft.stages.map((stage) => ({
          id: stage.id,
          label: stage.label || stage.id,
        }))}
        activeId={activeStage.id}
        onChange={setActiveStageId}
      />
      <div className="bd-detail-grid">
        <label className="bd-field">
          <span>階段標籤</span>
          <input
            type="text"
            value={activeStage.label}
            onChange={(event) =>
              updateStage(activeStage.id, (stage) => ({
                ...stage,
                label: event.target.value,
              }))
            }
          />
        </label>
        <label className="bd-field">
          <span>等級下限</span>
          <input
            type="number"
            min={1}
            value={activeStage.levelRange[0]}
            onChange={(event) =>
              updateStage(activeStage.id, (stage) => ({
                ...stage,
                levelRange: [
                  Number(event.target.value) || 1,
                  stage.levelRange[1],
                ],
              }))
            }
          />
        </label>
        <label className="bd-field">
          <span>等級上限</span>
          <input
            type="number"
            min={1}
            value={activeStage.levelRange[1]}
            onChange={(event) =>
              updateStage(activeStage.id, (stage) => ({
                ...stage,
                levelRange: [
                  stage.levelRange[0],
                  Number(event.target.value) || stage.levelRange[0],
                ],
              }))
            }
          />
        </label>
        <label className="bd-field bd-field--wide">
          <span>主技能升級優先（逗號分隔）</span>
          <input
            type="text"
            value={activeStage.mainSkills.join("，")}
            onChange={(event) =>
              updateStage(activeStage.id, (stage) => ({
                ...stage,
                mainSkills: event.target.value
                  .split(/[,，]/)
                  .map((value) => value.trim())
                  .filter(Boolean),
              }))
            }
          />
        </label>
      </div>
      <div className="bd-draft-skill-links">
        <div className="bd-detail-section-title-row">
          <h3>技能連結</h3>
          <button
            type="button"
            className="bd-btn-secondary"
            onClick={() =>
              updateStage(activeStage.id, (stage) => ({
                ...stage,
                skillLinks: [...stage.skillLinks, { text: "" }],
              }))
            }
          >
            新增連結
          </button>
        </div>
        {activeStage.skillLinks.map((link, index) => (
          <div key={`${activeStage.id}-link-${index}`} className="bd-draft-skill-link-row">
            <input
              type="text"
              className="bd-draft-skill-link-text"
              value={link.text}
              placeholder="主技能 - 輔助 - …"
              onChange={(event) =>
                updateStage(activeStage.id, (stage) => ({
                  ...stage,
                  skillLinks: stage.skillLinks.map((entry, entryIndex) =>
                    entryIndex === index
                      ? { ...entry, text: event.target.value }
                      : entry,
                  ),
                }))
              }
            />
            <select
              value={link.weaponSet ?? "none"}
              onChange={(event) => {
                const value = event.target.value as WeaponSetChoice;
                updateStage(activeStage.id, (stage) => ({
                  ...stage,
                  skillLinks: stage.skillLinks.map((entry, entryIndex) => {
                    if (entryIndex !== index) {
                      return entry;
                    }
                    if (value === "none") {
                      const { weaponSet: _removed, ...rest } = entry;
                      return rest;
                    }
                    return { ...entry, weaponSet: value };
                  }),
                }));
              }}
            >
              {WEAPON_SET_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={() =>
                updateStage(activeStage.id, (stage) => ({
                  ...stage,
                  skillLinks: stage.skillLinks.filter(
                    (_entry, entryIndex) => entryIndex !== index,
                  ),
                }))
              }
            >
              移除
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildDraft, BuildDraftStage } from "../src/types";
import { TabBar } from "./components/TabBar";
import { WEAPON_SET_OPTIONS, type WeaponSetChoice } from "./characterOptions";

const DRAFT_LANGUAGE_OPTIONS = ["zh-CN", "zh-TW", "en", "mixed"] as const;

interface BuildDraftMetadataFormProps {
  draft: BuildDraft;
  onChange: (draft: BuildDraft) => void;
}

export function BuildDraftMetadataForm({
  draft,
  onChange,
}: BuildDraftMetadataFormProps) {
  const { t } = useTranslation();
  const character = draft.character ?? { classes: [], ascendancies: [] };

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">{t("metadata.sectionTitle")}</h2>
      <div className="bd-detail-grid">
        <label className="bd-field">
          <span>{t("metadata.name")}</span>
          <input
            type="text"
            value={draft.name}
            onChange={(event) =>
              onChange({ ...draft, name: event.target.value })
            }
          />
        </label>
        <label className="bd-field">
          <span>{t("metadata.idReadonly")}</span>
          <input type="text" value={draft.id} readOnly />
        </label>
        <label className="bd-field">
          <span>{t("metadata.languageDraft")}</span>
          <select
            value={draft.language}
            onChange={(event) =>
              onChange({ ...draft, language: event.target.value })
            }
          >
            {DRAFT_LANGUAGE_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {t(`language.options.${value}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>{t("metadata.gameVersion")}</span>
          <input
            type="text"
            value={draft.gameVersion}
            onChange={(event) =>
              onChange({ ...draft, gameVersion: event.target.value })
            }
          />
        </label>
        <label className="bd-field bd-field--wide">
          <span>{t("metadata.tags")}</span>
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
          <span>{t("metadata.overview")}</span>
          <textarea
            rows={2}
            value={draft.overview}
            onChange={(event) =>
              onChange({ ...draft, overview: event.target.value })
            }
          />
        </label>
        <label className="bd-field">
          <span>{t("metadata.sourceSite")}</span>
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
          <span>{t("metadata.sourceAuthor")}</span>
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
          <span>{t("metadata.sourceUrl")}</span>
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
          <span>{t("metadata.classesCsv")}</span>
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
          <span>{t("metadata.draftStatus")}</span>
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
  const { t } = useTranslation();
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
      <h2 className="bd-detail-section-title">{t("stages.draftSection")}</h2>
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
          <span>{t("stages.stageLabel")}</span>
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
          <span>{t("stages.levelMin")}</span>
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
          <span>{t("stages.levelMax")}</span>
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
          <span>{t("stages.mainSkillsCsv")}</span>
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
          <h3>{t("stages.skillLinks")}</h3>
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
            {t("stages.addLink")}
          </button>
        </div>
        {activeStage.skillLinks.map((link, index) => (
          <div key={`${activeStage.id}-link-${index}`} className="bd-draft-skill-link-row">
            <input
              type="text"
              className="bd-draft-skill-link-text"
              value={link.text}
              placeholder={t("stages.skillLinkPlaceholder")}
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
                  {t(`characterOptions.weaponSet.${option.value}`, option.label)}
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
              {t("stages.removeLink")}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

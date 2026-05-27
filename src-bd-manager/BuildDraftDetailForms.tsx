import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  BuildDraft,
  BuildDraftGear,
  BuildDraftGearAffix,
  BuildDraftStage,
} from "../src/types";
import {
  countDraftExtractStats,
  countStageExtractStats,
  detectDraftQualityWarnings,
} from "../src/shared/draftTextSanitize";
import { TabBar } from "./components/TabBar";
import {
  GEAR_SLOT_OPTIONS,
  WEAPON_SET_OPTIONS,
  type WeaponSetChoice,
} from "./characterOptions";

const DRAFT_LANGUAGE_OPTIONS = ["zh-CN", "zh-TW", "en", "mixed"] as const;

interface BuildDraftMetadataFormProps {
  draft: BuildDraft;
  onChange: (draft: BuildDraft) => void;
}

export function BuildDraftQualityBanner({ draft }: { draft: BuildDraft }) {
  const { t } = useTranslation();
  const warnings = detectDraftQualityWarnings(draft);
  const stats = countDraftExtractStats(draft);
  if (warnings.length === 0) {
    return (
      <div className="bd-draft-quality bd-draft-quality--ok" role="status">
        <span>
          {t("draftQuality.summaryOk", {
            stages: stats.stageCount,
            skillLinks: stats.skillLinkCount,
            gear: stats.gearCount,
            affixes: stats.affixCount,
            promptVersion: draft.draft.promptVersion,
          })}
        </span>
      </div>
    );
  }
  return (
    <div className="bd-draft-quality bd-draft-quality--warn" role="status">
      <p>{t("draftQuality.summaryWarn", { count: warnings.length })}</p>
      <ul className="bd-draft-quality-list">
        {warnings.map((item) => (
          <li key={`${item.path}-${item.code}`}>
            <code>{item.path}</code> — {item.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BuildDraftMetadataForm({
  draft,
  onChange,
}: BuildDraftMetadataFormProps) {
  const { t } = useTranslation();
  const character = draft.character ?? { classes: [], ascendancies: [] };

  return (
    <section className="bd-detail-section">
      <BuildDraftQualityBanner draft={draft} />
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
      <DraftStageExtractSummary stage={activeStage} />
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

      <DraftStageGearPanel
        stage={activeStage}
        onChange={(nextStage) => updateStage(activeStage.id, () => nextStage)}
      />

      <DraftStageNotesPanel notes={activeStage.notes} />
    </section>
  );
}

function DraftStageExtractSummary({ stage }: { stage: BuildDraftStage }) {
  const { t } = useTranslation();
  const stats = countStageExtractStats(stage);
  return (
    <p className="bd-draft-stage-stats" role="status">
      {stats.gearInherited
        ? t("draftQuality.stageStatsInherited", {
            skillLinks: stats.skillLinkCount,
          })
        : t("draftQuality.stageStats", {
            skillLinks: stats.skillLinkCount,
            gear: stats.gearCount,
            affixes: stats.affixCount,
          })}
    </p>
  );
}

function DraftStageNotesPanel({ notes }: { notes: string[] }) {
  const { t } = useTranslation();
  return (
    <div className="bd-draft-notes-panel">
      <h3>{t("stages.notesReadonlyTitle")}</h3>
      {notes.length === 0 ? (
        <p className="bd-draft-notes-empty">{t("stages.notesEmpty")}</p>
      ) : (
        <ul className="bd-draft-notes-list">
          {notes.map((note, index) => (
            <li key={`note-${index}`}>{note}</li>
          ))}
        </ul>
      )}
      <p className="bd-draft-notes-hint">{t("stages.notesReadonlyHint")}</p>
    </div>
  );
}

function DraftStageGearPanel({
  stage,
  onChange,
}: {
  stage: BuildDraftStage;
  onChange: (stage: BuildDraftStage) => void;
}) {
  const { t } = useTranslation();

  const setGearSameAsPrevious = (checked: boolean) => {
    onChange({
      ...stage,
      gearSameAsPrevious: checked || undefined,
      gear: checked ? [] : stage.gear,
    });
  };

  const updateGearItem = (index: number, item: BuildDraftGear) => {
    const gear = [...stage.gear];
    gear[index] = item;
    onChange({ ...stage, gear });
  };

  const removeGearItem = (index: number) => {
    onChange({
      ...stage,
      gear: stage.gear.filter((_item, itemIndex) => itemIndex !== index),
    });
  };

  const addGearItem = () => {
    onChange({
      ...stage,
      gearSameAsPrevious: undefined,
      gear: [
        ...stage.gear,
        {
          id: `gear-${stage.gear.length + 1}`,
          slot: "weapon",
          label: "",
          bases: [],
          affixes: [],
        },
      ],
    });
  };

  return (
    <div className="bd-draft-gear-panel">
      <div className="bd-detail-section-title-row">
        <h3>{t("stages.gearTitle")}</h3>
        <label className="bd-draft-gear-same">
          <input
            type="checkbox"
            checked={Boolean(stage.gearSameAsPrevious)}
            onChange={(event) => setGearSameAsPrevious(event.target.checked)}
          />
          {t("stages.gearSameAsPrevious")}
        </label>
        {!stage.gearSameAsPrevious && (
          <button type="button" className="bd-btn-secondary" onClick={addGearItem}>
            {t("stages.addGear")}
          </button>
        )}
      </div>

      {stage.gearSameAsPrevious ? (
        <p className="bd-draft-gear-same-banner">{t("stages.gearInherited")}</p>
      ) : stage.gear.length === 0 ? (
        <p className="bd-draft-gear-empty">{t("stages.gearEmptyHint")}</p>
      ) : (
        stage.gear.map((item, index) => (
          <DraftGearCard
            key={`${item.id}-${index}`}
            item={item}
            onChange={(next) => updateGearItem(index, next)}
            onRemove={() => removeGearItem(index)}
          />
        ))
      )}
    </div>
  );
}

function DraftGearCard({
  item,
  onChange,
  onRemove,
}: {
  item: BuildDraftGear;
  onChange: (item: BuildDraftGear) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();

  const updateAffix = (affixIndex: number, affix: BuildDraftGearAffix) => {
    const affixes = [...item.affixes];
    affixes[affixIndex] = affix;
    onChange({ ...item, affixes });
  };

  const addAffix = () => {
    onChange({
      ...item,
      affixes: [...item.affixes, { label: "" }],
    });
  };

  return (
    <div className="bd-draft-gear-card">
      <div className="bd-draft-gear-card-header">
        <strong>{item.label || item.id || t("stages.gearUntitled")}</strong>
        <button type="button" className="bd-btn-secondary" onClick={onRemove}>
          {t("stages.removeGear")}
        </button>
      </div>
      <div className="bd-detail-grid">
        <label className="bd-field">
          <span>{t("stages.gearId")}</span>
          <input
            type="text"
            value={item.id}
            onChange={(event) => onChange({ ...item, id: event.target.value })}
          />
        </label>
        <label className="bd-field">
          <span>{t("stages.gearSlot")}</span>
          <select
            value={item.slot}
            onChange={(event) => onChange({ ...item, slot: event.target.value })}
          >
            {GEAR_SLOT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>{t("stages.gearLabel")}</span>
          <input
            type="text"
            value={item.label}
            onChange={(event) => onChange({ ...item, label: event.target.value })}
          />
        </label>
        <label className="bd-field">
          <span>{t("stages.gearCategory")}</span>
          <input
            type="text"
            value={item.category ?? ""}
            placeholder={t("stages.gearCategoryPlaceholder")}
            onChange={(event) =>
              onChange({
                ...item,
                category: event.target.value.trim() || undefined,
              })
            }
          />
        </label>
        <label className="bd-field">
          <span>{t("stages.gearWeaponSet")}</span>
          <select
            value={item.weaponSet ?? "none"}
            onChange={(event) => {
              const value = event.target.value as WeaponSetChoice;
              if (value === "none") {
                const { weaponSet: _removed, ...rest } = item;
                onChange(rest);
                return;
              }
              onChange({ ...item, weaponSet: value });
            }}
          >
            {WEAPON_SET_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(`characterOptions.weaponSet.${option.value}`, option.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field bd-field--wide">
          <span>{t("stages.gearBases")}</span>
          <input
            type="text"
            value={item.bases.join("，")}
            onChange={(event) =>
              onChange({
                ...item,
                bases: event.target.value
                  .split(/[,，]/)
                  .map((base) => base.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
      </div>

      <div className="bd-draft-affixes">
        <div className="bd-detail-section-title-row">
          <h4>{t("stages.affixesTitle")}</h4>
          <button type="button" className="bd-btn-secondary" onClick={addAffix}>
            {t("stages.addAffix")}
          </button>
        </div>
        {item.affixes.map((affix, affixIndex) => (
          <div key={`affix-${affixIndex}`} className="bd-draft-affix-row">
            <input
              type="text"
              value={affix.label}
              placeholder={t("stages.affixLabel")}
              onChange={(event) =>
                updateAffix(affixIndex, { ...affix, label: event.target.value })
              }
            />
            <input
              type="text"
              value={affix.note ?? ""}
              placeholder={t("stages.affixNote")}
              onChange={(event) =>
                updateAffix(affixIndex, {
                  ...affix,
                  note: event.target.value || undefined,
                })
              }
            />
            <input
              type="text"
              value={affix.source ?? ""}
              placeholder={t("stages.affixSource")}
              onChange={(event) =>
                updateAffix(affixIndex, {
                  ...affix,
                  source: event.target.value || undefined,
                })
              }
            />
            <label className="bd-draft-affix-upgrade">
              <input
                type="checkbox"
                checked={Boolean(affix.upgradeTarget)}
                onChange={(event) =>
                  updateAffix(affixIndex, {
                    ...affix,
                    upgradeTarget: event.target.checked || undefined,
                  })
                }
              />
              {t("stages.affixUpgradeTarget")}
            </label>
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={() =>
                onChange({
                  ...item,
                  affixes: item.affixes.filter(
                    (_entry, entryIndex) => entryIndex !== affixIndex,
                  ),
                })
              }
            >
              {t("stages.removeAffix")}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

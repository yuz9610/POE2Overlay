import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  BuildExtraHint,
  BuildInfo,
  BuildStage,
  GearCatalogSummary,
} from "../src/types";
import type { AreasCatalogIndex } from "./useBdCatalog";
import type { GemIndex } from "../src/utils/gemIndex";
import {
  BUILD_ASCENDANCY_OPTIONS,
  BUILD_CLASS_OPTIONS,
  BUILD_LANGUAGE_OPTIONS,
} from "./characterOptions";
import { EditableMultiSelectField } from "./components/EditableMultiSelectField";
import { TabBar } from "./components/TabBar";
import { ConversionFieldShell } from "./ConversionDiagnosticsContext";
import { ConversionStatusBadge } from "./ConversionStatusBadge";
import { StageGearPanel } from "./StageGearPanel";
import { StagePassivesPanel } from "./StagePassivesPanel";
import { StageSkillsPanel } from "./StageSkillsPanel";

interface BuildMetadataFormProps {
  draft: BuildInfo;
  onChange: (draft: BuildInfo) => void;
}

export function BuildMetadataForm({ draft, onChange }: BuildMetadataFormProps) {
  const { t } = useTranslation();
  const source = draft.source ?? {
    site: "",
    author: "",
    url: "",
    updatedAt: "",
  };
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
          <span>{t("metadata.language")}</span>
          <select
            value={draft.language || "zh-TW"}
            onChange={(event) =>
              onChange({ ...draft, language: event.target.value })
            }
          >
            {BUILD_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(`language.options.${option.value}`, option.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>{t("metadata.gameVersionReadonly")}</span>
          <input type="text" value={draft.gameVersion} readOnly />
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
          <span>{t("metadata.sourceAuthor")}</span>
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
          <span>{t("metadata.url")}</span>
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
          <span>{t("metadata.updatedAt")}</span>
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
            label={t("metadata.classes")}
            selected={character.classes}
            options={BUILD_CLASS_OPTIONS.map((value) => ({
              value,
              label: t(`characterOptions.classes.${value}`, value),
            }))}
            onChange={(classes) =>
              onChange({
                ...draft,
                character: { ...character, classes },
              })
            }
            placeholder={t("metadata.classesPlaceholder")}
            emptyLabel={t("metadata.classesEmpty")}
          />
        </div>
        <div className="bd-field bd-field--wide">
          <EditableMultiSelectField
            label={t("metadata.ascendancies")}
            selected={character.ascendancies}
            options={BUILD_ASCENDANCY_OPTIONS.map((value) => ({
              value,
              label: t(`characterOptions.ascendancies.${value}`, value),
            }))}
            onChange={(ascendancies) =>
              onChange({
                ...draft,
                character: { ...character, ascendancies },
              })
            }
            placeholder={t("metadata.ascendanciesPlaceholder")}
            emptyLabel={t("metadata.ascendanciesEmpty")}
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
  const { t } = useTranslation();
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
        <h2 className="bd-detail-section-title">{t("stages.sectionTitle")}</h2>
        <p className="bd-area-panel-empty">{t("stages.stagesEmpty")}</p>
      </section>
    );
  }

  const activeId = stage?.id ?? draft.stages[0].id;

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">{t("stages.sectionTitle")}</h2>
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
              <span>{t("stages.label")}</span>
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
              <span>{t("stages.levelRange")}</span>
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
  areasIndex: AreasCatalogIndex | null;
  onChange: (draft: BuildInfo) => void;
}

export function BuildExtraHintsSection({
  draft,
  areasIndex,
  onChange,
}: BuildExtraHintsSectionProps) {
  const { t } = useTranslation();

  const updateHint = (index: number, hint: BuildExtraHint) => {
    const extraHints = [...draft.extraHints];
    extraHints[index] = hint;
    onChange({ ...draft, extraHints });
  };

  const addHint = () => {
    onChange({
      ...draft,
      extraHints: [...draft.extraHints, { areaRef: "", hint: "" }],
    });
  };

  const removeHint = (index: number) => {
    onChange({
      ...draft,
      extraHints: draft.extraHints.filter((_, hintIndex) => hintIndex !== index),
    });
  };

  /**
   * BD Manager edits extraHints by **localized area name** for ergonomic UX
   * but persists the `areaRef` (poe2db page slug) to JSON. When the user
   * picks a name from the datalist we resolve the slug via `areasIndex`;
   * unmatched names trigger a warning and the slug stays empty so the user
   * can correct it before saving.
   */
  const slugToDisplay = (slug: string) =>
    areasIndex?.bySlug.get(slug)?.name ?? slug;
  const displayToSlug = (name: string) =>
    areasIndex?.byName.get(name.trim())?.stableId ?? "";

  return (
    <section className="bd-detail-section">
      <h2 className="bd-detail-section-title">{t("extraHints.sectionTitle")}</h2>
      {draft.extraHints.length > 0 && (
        <div className="bd-extra-hints-row bd-extra-hints-row--header">
          <span>{t("extraHints.columnArea")}</span>
          <span>{t("extraHints.columnHint")}</span>
          <span className="bd-extra-hints-actions-heading" aria-hidden="true" />
        </div>
      )}
      {draft.extraHints.map((hint, index) => {
        const displayName = slugToDisplay(hint.areaRef);
        const inCatalog =
          hint.areaRef.trim().length === 0 || !!areasIndex?.bySlug.has(hint.areaRef);
        const areaPath = `extraHints[${index}].areaRef`;
        return (
          <div key={`extra-hint-${index}`} className="bd-extra-hints-row">
            <ConversionFieldShell
              path={areaPath}
              className="bd-extra-hint-name"
            >
            <div className="bd-extra-hint-name">
              <ConversionStatusBadge path={areaPath} />
              <input
                type="text"
                className="bd-extra-hint-input"
                list="bd-area-name-list"
                placeholder={t("extraHints.inputAreaPlaceholder")}
                value={displayName}
                onChange={(event) =>
                  updateHint(index, {
                    ...hint,
                    areaRef:
                      displayToSlug(event.target.value) || event.target.value,
                  })
                }
              />
              {!inCatalog && (
                <span className="bd-field-warning">
                  {t("extraHints.notInCatalog")}
                </span>
              )}
            </div>
            </ConversionFieldShell>
            <input
              type="text"
              className="bd-extra-hint-input bd-extra-hint-text"
              placeholder={t("extraHints.inputHintPlaceholder")}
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
              {t("extraHints.delete")}
            </button>
          </div>
        );
      })}
      <button type="button" className="bd-btn-add" onClick={addHint}>
        {t("extraHints.add")}
      </button>
    </section>
  );
}

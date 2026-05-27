import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildSkillLinkEntry } from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import type { WeaponSetChoice } from "./characterOptions";
import { WEAPON_SET_OPTIONS } from "./characterOptions";
import {
  FIRST_LINK_GEM_KINDS,
  gemDisplayForSlug,
  isValidFirstLinkGem,
} from "./gemPickerOptions";
import { GemSearchPicker } from "./components/GemSearchPicker";
import {
  applyWeaponSet,
  entryFromParts,
  MAX_SKILL_LINK_GEMS,
  partsFromEntry,
  toggleMainSkillRef,
  weaponSetFromEntry,
  weaponSetLabel,
} from "./skillLinkUtils";
import { EditModal } from "./components/EditModal";
import { useConversionDiagnostics } from "./ConversionDiagnosticsContext";
import { ConversionStatusBadge } from "./ConversionStatusBadge";
import { conversionAnchorId } from "./conversionDiagnostics";

interface SkillLinkEditFormProps {
  entry: BuildSkillLinkEntry;
  gemIndex: GemIndex | null;
  stageIndex?: number;
  linkIndex?: number;
  mainSkillRefs: string[];
  onMainSkillRefsChange: (mainSkillRefs: string[]) => void;
  onDraftChange: (entry: BuildSkillLinkEntry) => void;
}

export function SkillLinkEditForm({
  entry,
  gemIndex,
  stageIndex,
  linkIndex,
  mainSkillRefs,
  onMainSkillRefsChange,
  onDraftChange,
}: SkillLinkEditFormProps) {
  const { t } = useTranslation();
  const conv = useConversionDiagnostics();
  const parts = partsFromEntry(entry);
  const weaponSet = weaponSetFromEntry(entry);
  const activeSkill = parts[0] ?? "";
  const [pickingGem, setPickingGem] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const canAddGem = parts.length < MAX_SKILL_LINK_GEMS;
  const firstLinkKinds = FIRST_LINK_GEM_KINDS;

  const updateParts = (nextParts: string[]) => {
    if (stageIndex !== undefined && linkIndex !== undefined) {
      conv?.clearPrefix(`stages[${stageIndex}].skillLinks[${linkIndex}]`);
    }
    onDraftChange(
      entryFromParts(
        nextParts.slice(0, MAX_SKILL_LINK_GEMS),
        weaponSet === "none" ? undefined : weaponSet,
      ),
    );
  };

  const addGem = (slug: string) => {
    if (!slug || parts.length >= MAX_SKILL_LINK_GEMS) {
      return;
    }
    if (parts.length === 0 && !isValidFirstLinkGem(gemIndex, slug)) {
      return;
    }
    updateParts([...parts, slug]);
    setPickingGem(false);
  };

  const replaceGem = (partIndex: number, slug: string) => {
    if (!slug) {
      return;
    }
    if (partIndex === 0 && !isValidFirstLinkGem(gemIndex, slug)) {
      return;
    }
    const previous = parts[partIndex];
    const nextParts = [...parts];
    nextParts[partIndex] = slug;
    updateParts(nextParts);
    if (partIndex === 0 && previous && previous !== slug) {
      onMainSkillRefsChange(toggleMainSkillRef(mainSkillRefs, previous, false));
    }
    setReplaceIndex(null);
  };

  const removeGem = (partIndex: number) => {
    const removed = parts[partIndex];
    const nextParts = parts.filter((_, gemIndex) => gemIndex !== partIndex);
    updateParts(nextParts);
    if (partIndex === 0 && removed) {
      onMainSkillRefsChange(toggleMainSkillRef(mainSkillRefs, removed, false));
    }
  };

  return (
    <div className="bd-skill-link-edit">
      {activeSkill && (
        <div className="bd-skill-link-meta-row">
          <label className="bd-upgrade-check" title={t("skills.upgradeCheckTitle")}>
            <input
              type="checkbox"
              checked={mainSkillRefs.includes(activeSkill)}
              onChange={(event) =>
                onMainSkillRefsChange(
                  toggleMainSkillRef(mainSkillRefs, activeSkill, event.target.checked),
                )
              }
            />
            <span>{t("skills.upgradeLabel")}</span>
          </label>
          <label className="bd-inline-field">
            <span>{t("skills.weaponSetField")}</span>
            <select
              value={weaponSet}
              onChange={(event) =>
                onDraftChange(
                  applyWeaponSet(entry, event.target.value as WeaponSetChoice),
                )
              }
            >
              {WEAPON_SET_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(`characterOptions.weaponSet.${option.value}`, option.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {!activeSkill && (
        <div className="bd-skill-link-meta-row">
          <label className="bd-inline-field">
            <span>{t("skills.weaponSetField")}</span>
            <select
              value={weaponSet}
              onChange={(event) =>
                onDraftChange(
                  applyWeaponSet(entry, event.target.value as WeaponSetChoice),
                )
              }
            >
              {WEAPON_SET_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(`characterOptions.weaponSet.${option.value}`, option.label)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="bd-gem-chain">
        {parts.map((part, partIndex) => {
          const gemPath =
            stageIndex !== undefined && linkIndex !== undefined
              ? `stages[${stageIndex}].skillLinks[${linkIndex}].gemRefs[${partIndex}]`
              : "";
          const gemIssueClass = gemPath ? conv?.fieldClassName(gemPath) : undefined;
          return (
          <div key={`${part}-${partIndex}`} className="bd-gem-chain-item">
            {partIndex > 0 && <span className="bd-gem-separator">-</span>}
            <div
              id={gemPath ? conversionAnchorId(gemPath) : undefined}
              className={[
                partIndex === 0
                  ? "bd-gem-chip bd-gem-chip--active"
                  : "bd-gem-chip",
                gemIssueClass,
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <button
                type="button"
                className="bd-gem-chip-body"
                title={`${part}${t("skills.replacePromptTitle")}`}
                onClick={() => setReplaceIndex(partIndex)}
              >
                {gemPath ? <ConversionStatusBadge path={gemPath} /> : null}
                {gemDisplayForSlug(gemIndex, part)}
                <span className="bd-gem-chip-sub">{part}</span>
              </button>
              <button
                type="button"
                className="bd-gem-chip-remove"
                title={t("skills.removeGem")}
                aria-label={t("skills.removeGem")}
                onClick={(event) => {
                  event.stopPropagation();
                  removeGem(partIndex);
                }}
              >
                ×
              </button>
            </div>
          </div>
          );
        })}
        {canAddGem && !pickingGem && (
          <>
            {parts.length > 0 && <span className="bd-gem-separator">-</span>}
            <button
              type="button"
              className="bd-gem-chip bd-gem-chip--add bd-btn-add"
              onClick={() => setPickingGem(true)}
            >
              <span>{t("skills.addLinkLabel")}</span>
              <span className="bd-gem-chip-sub">{t("skills.catalogHint")}</span>
            </button>
          </>
        )}
        {pickingGem && canAddGem && (
          <GemSearchPicker
            gemIndex={gemIndex}
            allowedKinds={parts.length === 0 ? firstLinkKinds : undefined}
            onSelect={addGem}
            onCancel={() => setPickingGem(false)}
          />
        )}
      </div>
      {replaceIndex !== null && parts[replaceIndex] !== undefined && (
        <EditModal
          open
          title={t("skills.replaceTitle")}
          showFooter={false}
          onClose={() => setReplaceIndex(null)}
          onConfirm={() => setReplaceIndex(null)}
        >
          <GemSearchPicker
            gemIndex={gemIndex}
            allowedKinds={replaceIndex === 0 ? firstLinkKinds : undefined}
            initialSlug={parts[replaceIndex]}
            selectedSlug={parts[replaceIndex]}
            onSelect={(slug) => replaceGem(replaceIndex, slug)}
            onCancel={() => setReplaceIndex(null)}
          />
        </EditModal>
      )}
      {parts.length >= MAX_SKILL_LINK_GEMS && (
        <p className="bd-skill-link-limit">{t("skills.chainLimit")}</p>
      )}
    </div>
  );
}

interface SkillLinkCardProps {
  entry: BuildSkillLinkEntry;
  gemIndex: GemIndex | null;
  mainSkillRefs: string[];
  index: number;
  onChange: (entry: BuildSkillLinkEntry) => void;
  onMainSkillRefsChange: (mainSkillRefs: string[]) => void;
  onRemove: () => void;
}

export function SkillLinkCard({
  entry,
  gemIndex,
  mainSkillRefs,
  index,
  onChange,
  onMainSkillRefsChange,
  onRemove,
}: SkillLinkCardProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draftEntry, setDraftEntry] = useState(entry);
  const [draftMainSkillRefs, setDraftMainSkillRefs] = useState(mainSkillRefs);

  useEffect(() => {
    if (!editing) {
      setDraftEntry(entry);
      setDraftMainSkillRefs(mainSkillRefs);
    }
  }, [entry, mainSkillRefs, editing]);

  const parts = partsFromEntry(entry);
  const weaponSet = weaponSetFromEntry(entry);
  const activeSkill = parts[0] ?? "";

  const openEdit = () => {
    setDraftEntry(entry);
    setDraftMainSkillRefs(mainSkillRefs);
    setEditing(true);
  };

  const confirmEdit = () => {
    onChange(draftEntry);
    onMainSkillRefsChange(draftMainSkillRefs);
    setEditing(false);
  };

  return (
    <>
      <article className="bd-skill-link-card bd-skill-link-card--browse">
        <div className="bd-skill-link-card-header">
          <strong>{t("skills.cardLink", { index: index + 1 })}</strong>
          <div className="bd-card-actions-col">
            <button type="button" className="bd-btn-delete" onClick={onRemove}>
              {t("skills.cardDelete")}
            </button>
            <button type="button" className="bd-btn-edit" onClick={openEdit}>
              {t("skills.cardEdit")}
            </button>
          </div>
        </div>
        <div className="bd-gem-chain">
          {parts.length === 0 ? (
            <span className="bd-skill-link-empty">{t("skills.chainEmpty")}</span>
          ) : (
            parts.map((part, partIndex) => (
              <div key={`${part}-${partIndex}`} className="bd-gem-chain-item">
                {partIndex > 0 && <span className="bd-gem-separator">-</span>}
                <span
                  className={
                    partIndex === 0
                      ? "bd-gem-chip bd-gem-chip--readonly bd-gem-chip--active"
                      : "bd-gem-chip bd-gem-chip--readonly"
                  }
                >
                  {gemDisplayForSlug(gemIndex, part)}
                  <span className="bd-gem-chip-sub">{part}</span>
                </span>
              </div>
            ))
          )}
        </div>
        {(activeSkill || weaponSet !== "none") && (
          <div className="bd-skill-link-meta-row bd-skill-link-meta-row--browse">
            {activeSkill && (
              <span className="bd-skill-link-meta-item">
                {mainSkillRefs.includes(activeSkill)
                  ? t("skills.cardUpgradeYes")
                  : t("skills.cardUpgradeNo")}
              </span>
            )}
            {weaponSet !== "none" && (
              <span className="bd-skill-link-meta-item">
                {t("skills.cardWeaponSet", { label: weaponSetLabel(weaponSet, t) })}
              </span>
            )}
          </div>
        )}
      </article>

      {editing && (
        <EditModal
          open={editing}
          title={t("skills.cardEditTitle", { index: index + 1 })}
          onClose={() => setEditing(false)}
          onConfirm={confirmEdit}
          confirmDisabled={partsFromEntry(draftEntry).length === 0}
        >
          <SkillLinkEditForm
            entry={draftEntry}
            gemIndex={gemIndex}
            mainSkillRefs={draftMainSkillRefs}
            onMainSkillRefsChange={setDraftMainSkillRefs}
            onDraftChange={setDraftEntry}
          />
        </EditModal>
      )}
    </>
  );
}

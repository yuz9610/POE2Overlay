import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildSkillLinkEntry } from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import type { WeaponSetChoice } from "./characterOptions";
import { WEAPON_SET_OPTIONS } from "./characterOptions";
import {
  FIRST_LINK_GEM_KINDS,
  gemDisplayForEnglishName,
  isValidFirstLinkGem,
} from "./gemPickerOptions";
import { GemSearchPicker } from "./components/GemSearchPicker";
import {
  applyWeaponSet,
  entryFromParts,
  MAX_SKILL_LINK_GEMS,
  partsFromEntry,
  toggleMainSkill,
  weaponSetFromEntry,
  weaponSetLabel,
} from "./skillLinkUtils";
import { EditModal } from "./components/EditModal";

interface SkillLinkEditFormProps {
  entry: BuildSkillLinkEntry;
  gemIndex: GemIndex | null;
  mainSkills: string[];
  onMainSkillsChange: (mainSkills: string[]) => void;
  onDraftChange: (entry: BuildSkillLinkEntry) => void;
}

export function SkillLinkEditForm({
  entry,
  gemIndex,
  mainSkills,
  onMainSkillsChange,
  onDraftChange,
}: SkillLinkEditFormProps) {
  const { t } = useTranslation();
  const parts = partsFromEntry(entry);
  const weaponSet = weaponSetFromEntry(entry);
  const activeSkill = parts[0] ?? "";
  const [pickingGem, setPickingGem] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const canAddGem = parts.length < MAX_SKILL_LINK_GEMS;
  const firstLinkKinds = FIRST_LINK_GEM_KINDS;

  const updateParts = (nextParts: string[]) => {
    onDraftChange(
      entryFromParts(
        nextParts.slice(0, MAX_SKILL_LINK_GEMS),
        weaponSet === "none" ? undefined : weaponSet,
      ),
    );
  };

  const addGem = (englishName: string) => {
    if (!englishName || parts.length >= MAX_SKILL_LINK_GEMS) {
      return;
    }
    if (parts.length === 0 && !isValidFirstLinkGem(gemIndex, englishName)) {
      return;
    }
    updateParts([...parts, englishName]);
    setPickingGem(false);
  };

  const replaceGem = (partIndex: number, englishName: string) => {
    if (!englishName) {
      return;
    }
    if (partIndex === 0 && !isValidFirstLinkGem(gemIndex, englishName)) {
      return;
    }
    const previous = parts[partIndex];
    const nextParts = [...parts];
    nextParts[partIndex] = englishName;
    updateParts(nextParts);
    if (partIndex === 0 && previous && previous !== englishName) {
      onMainSkillsChange(toggleMainSkill(mainSkills, previous, false));
    }
    setReplaceIndex(null);
  };

  const removeGem = (partIndex: number) => {
    const removed = parts[partIndex];
    const nextParts = parts.filter((_, gemIndex) => gemIndex !== partIndex);
    updateParts(nextParts);
    if (partIndex === 0 && removed) {
      onMainSkillsChange(toggleMainSkill(mainSkills, removed, false));
    }
  };

  return (
    <div className="bd-skill-link-edit">
      {activeSkill && (
        <div className="bd-skill-link-meta-row">
          <label className="bd-upgrade-check" title={t("skills.upgradeCheckTitle")}>
            <input
              type="checkbox"
              checked={mainSkills.includes(activeSkill)}
              onChange={(event) =>
                onMainSkillsChange(
                  toggleMainSkill(mainSkills, activeSkill, event.target.checked),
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
        {parts.map((part, partIndex) => (
          <div key={`${part}-${partIndex}`} className="bd-gem-chain-item">
            {partIndex > 0 && <span className="bd-gem-separator">-</span>}
            <div
              className={
                partIndex === 0
                  ? "bd-gem-chip bd-gem-chip--active"
                  : "bd-gem-chip"
              }
            >
              <button
                type="button"
                className="bd-gem-chip-body"
                title={`${part}${t("skills.replacePromptTitle")}`}
                onClick={() => setReplaceIndex(partIndex)}
              >
                {gemDisplayForEnglishName(gemIndex, part)}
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
        ))}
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
            initialEnglishName={parts[replaceIndex]}
            selectedEnglishName={parts[replaceIndex]}
            onSelect={(englishName) => replaceGem(replaceIndex, englishName)}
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
  mainSkills: string[];
  index: number;
  onChange: (entry: BuildSkillLinkEntry) => void;
  onMainSkillsChange: (mainSkills: string[]) => void;
  onRemove: () => void;
}

export function SkillLinkCard({
  entry,
  gemIndex,
  mainSkills,
  index,
  onChange,
  onMainSkillsChange,
  onRemove,
}: SkillLinkCardProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draftEntry, setDraftEntry] = useState(entry);
  const [draftMainSkills, setDraftMainSkills] = useState(mainSkills);

  useEffect(() => {
    if (!editing) {
      setDraftEntry(entry);
      setDraftMainSkills(mainSkills);
    }
  }, [entry, mainSkills, editing]);

  const parts = partsFromEntry(entry);
  const weaponSet = weaponSetFromEntry(entry);
  const activeSkill = parts[0] ?? "";

  const openEdit = () => {
    setDraftEntry(entry);
    setDraftMainSkills(mainSkills);
    setEditing(true);
  };

  const confirmEdit = () => {
    onChange(draftEntry);
    onMainSkillsChange(draftMainSkills);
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
                  {gemDisplayForEnglishName(gemIndex, part)}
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
                {mainSkills.includes(activeSkill)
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
            mainSkills={draftMainSkills}
            onMainSkillsChange={setDraftMainSkills}
            onDraftChange={setDraftEntry}
          />
        </EditModal>
      )}
    </>
  );
}

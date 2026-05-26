import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildGearAffix, BuildGearPlan } from "../src/types";
import type { GearSlotOption } from "../src/types";
import { appLog } from "../src/shared/appLog";
import {
  GEAR_SLOT_OPTIONS,
  WEAPON_SET_OPTIONS,
  type WeaponSetChoice,
} from "./characterOptions";
import { EditableMultiSelectField } from "./components/EditableMultiSelectField";
import { AffixSearchPicker } from "./components/AffixSearchPicker";
import { useDragReorder } from "./components/useDragReorder";
import {
  affixOptionsForCategorySlug,
  baseEntriesForCategorySlug,
  derivedGearMeta,
  findSlotOptionBySlug,
  flatAffixPickerOptions,
  parseAffixOptionValue,
  slotLabelOptions,
  type AffixPickerOption,
  type GearCatalogIndex,
} from "./gearCatalogUtils";

interface GearPlanEditFormProps {
  plan: BuildGearPlan;
  slotOptions: GearSlotOption[];
  catalog: GearCatalogIndex;
  onChange: (plan: BuildGearPlan) => void;
}

function weaponSetChoice(plan: BuildGearPlan): WeaponSetChoice {
  if (plan.weaponSet === "set2") {
    return "set2";
  }
  if (plan.weaponSet === "set1") {
    return "set1";
  }
  return "none";
}

function applyWeaponSetChoice(
  plan: BuildGearPlan,
  choice: WeaponSetChoice,
): BuildGearPlan {
  if (choice === "none") {
    return { ...plan, weaponSet: undefined };
  }
  return { ...plan, weaponSet: choice };
}

function isWeaponLikeSlot(slot: string): boolean {
  return slot === "weapon" || slot === "offhand";
}

function fallbackAffixLabel(
  modFamily: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  return t(`gear.affixLabel.${modFamily}`, modFamily);
}

function sameAffixIdentity(
  left: BuildGearAffix | undefined,
  right: BuildGearAffix | undefined,
): boolean {
  return Boolean(
    left &&
      right &&
      left.modFamily === right.modFamily &&
      left.generationType === right.generationType &&
      (left.sourceType ?? "normal") === (right.sourceType ?? "normal") &&
      (left.template ?? "") === (right.template ?? ""),
  );
}

/**
 * Key prefix for legacy chips — affixes loaded from an older 1.0 build whose
 * `(modFamily, sourceType, template)` triple can't be resolved against the
 * current catalog. The prefix guarantees these values can't collide with real
 * picker values produced by {@link affixOptionValue}.
 */
const LEGACY_KEY_PREFIX = "legacy:";

/**
 * Resolve the multiselect value for an affix:
 *
 * 1. **Modern affix** (`template` + matching catalog option) → opaque
 *    `${sourceType}|${generationType}|${template}` triple key.
 * 2. **Legacy with unique-match** — affix has no `template` but its
 *    `(modFamily, generationType[, sourceType])` matches **exactly one**
 *    catalog option → silently resolve to that option's value (i.e. auto-
 *    upgrade on next save). Mirrors I032-04 follow-up 5 Q1 decision A.
 * 3. **Anything else** → opaque `legacy:{modFamily}` chip so the row stays
 *    visible until the user re-picks.
 */
function affixPickerValue(
  affix: BuildGearAffix,
  pickerOptions: AffixPickerOption[],
): string {
  const effectiveSource = affix.sourceType ?? "normal";
  if (affix.template) {
    const exact = pickerOptions.find(
      (row) =>
        row.option.template === affix.template &&
        row.option.sourceType === effectiveSource &&
        row.option.generationType === affix.generationType,
    );
    if (exact) {
      return exact.value;
    }
  }
  // Legacy 1-to-1 auto-resolve: same modFamily + generationType (+ sourceType
  // if the affix declares one) maps to exactly one catalog option.
  const familyMatches = pickerOptions.filter(
    (row) =>
      row.option.modFamily === affix.modFamily &&
      row.option.generationType === affix.generationType &&
      (affix.sourceType
        ? row.option.sourceType === affix.sourceType
        : row.option.sourceType === "normal"),
  );
  if (familyMatches.length === 1) {
    return familyMatches[0].value;
  }
  return `${LEGACY_KEY_PREFIX}${affix.modFamily}`;
}

interface AffixChainProps {
  affixes: BuildGearAffix[];
  /**
   * Pre-computed (catalog-resolved) labels per affix index. `null` rows are
   * legacy affixes that could not be resolved against the current catalog
   * — the chip still renders with a `[legacy]`-prefixed fallback so the
   * user can see and remove it.
   */
  labels: (string | null)[];
  emptyMessage: string;
  legacyFallbackLabel: (modFamily: string) => string;
  pickerOptions: AffixPickerOption[];
  /** Already-selected picker values (for excluding from the add picker). */
  selectedValues: string[];
  /** Localized strings for the inline picker. */
  pickerPlaceholder: string;
  pickerEmptyMessage: string;
  addLabel: string;
  removeLabel: string;
  /** Whether a slot/category is selected (drives empty-state messaging). */
  hasCategory: boolean;
  onReorder: (next: BuildGearAffix[]) => void;
  onRemove: (index: number) => void;
  onAdd: (affix: BuildGearAffix) => void;
}

/**
 * Horizontal chip chain of selected affixes + trailing "Add" pill — the
 * single source of truth for the affix list on a gear plan (I032-04
 * follow-up 7 redesign, mirroring the SkillLink gem chain UX).
 *
 * - Drag any chip to reorder. The whole chip is the drag handle; the ×
 *   remove button isolates its own `mousedown` so clicking it doesn't kick
 *   off a drag on the parent (same pattern as `bd-gem-chip-remove`).
 * - The × button is hidden until hover / focus-within (see
 *   `.bd-affix-chip-remove` styles), keeping the resting layout clean.
 * - The trailing "+ Add" pill toggles to an inline {@link AffixSearchPicker}
 *   (single-pick), instead of the old modal multi-select. Excludes already-
 *   selected affixes so the user can't pick a duplicate by accident.
 * - Ordering written back through `onReorder` is the persisted order in
 *   `BuildGearPlan.affixes` (JSON `affixes[]` is order-preserving — see
 *   `docs/BUILD_JSON.md`).
 */
function AffixChain({
  affixes,
  labels,
  emptyMessage,
  legacyFallbackLabel,
  pickerOptions,
  selectedValues,
  pickerPlaceholder,
  pickerEmptyMessage,
  addLabel,
  removeLabel,
  hasCategory,
  onReorder,
  onRemove,
  onAdd,
}: AffixChainProps) {
  const {
    dragIndex,
    dropTargetIndex,
    getDragHandleProps,
    getContainerProps,
    getDragStyle,
  } =
    useDragReorder<BuildGearAffix, HTMLDivElement>(
      affixes,
      onReorder,
      "affix-chip",
    );
  const [picking, setPicking] = useState(false);
  const containerDropProps = getContainerProps();
  const dragging = dragIndex !== null;

  // Translate a picker option (selected via the inline picker) into a
  // BuildGearAffix the same way the legacy modal merge step did.
  const handlePick = (value: string) => {
    const parsed = parseAffixOptionValue(value);
    if (!parsed) {
      return;
    }
    const match = pickerOptions.find((row) => row.value === value);
    if (!match) {
      return;
    }
    onAdd({
      modFamily: match.option.modFamily,
      generationType: parsed.generationType,
      sourceType: parsed.sourceType,
      template: parsed.template,
    });
    setPicking(false);
  };

  const showEmpty = affixes.length === 0 && !picking;

  return (
    <div
      className={dragging ? "bd-affix-chain bd-affix-chain--dragging" : "bd-affix-chain"}
      {...containerDropProps}
    >
      {affixes.map((affix, index) => {
        const resolvedLabel = labels[index];
        const label =
          resolvedLabel ?? `[legacy] ${legacyFallbackLabel(affix.modFamily)}`;
        const isDragging = dragIndex === index;
        const isDropTarget =
          dragIndex !== null && dropTargetIndex === index && dragIndex !== index;
        const dragProps = getDragHandleProps(index);
        return (
          <div
            key={`${affix.modFamily}-${affix.template ?? ""}-${index}`}
            className={[
              "bd-affix-chip",
              isDragging ? "bd-affix-chip--dragging" : "",
              isDropTarget ? "bd-affix-chip--drop-target" : "",
              resolvedLabel ? "" : "bd-affix-chip--legacy",
            ]
              .filter(Boolean)
              .join(" ")}
            {...dragProps}
            style={getDragStyle(index)}
            aria-grabbed={isDragging}
            title={label}
          >
            <span className="bd-affix-chip-label">{label}</span>
            <button
              type="button"
              draggable={false}
              className="bd-affix-chip-remove"
              aria-label={removeLabel}
              title={removeLabel}
              onClick={() => onRemove(index)}
              onMouseDown={(event) => {
                event.stopPropagation();
              }}
              onPointerDown={(event) => {
                event.stopPropagation();
              }}
            >
              ×
            </button>
          </div>
        );
      })}

      {showEmpty && (
        <span className="bd-affix-chain-empty">{emptyMessage}</span>
      )}

      {!picking && hasCategory && (
        <button
          type="button"
          className="bd-affix-chip bd-affix-chip--add bd-btn-add"
          onClick={() => setPicking(true)}
        >
          + {addLabel}
        </button>
      )}

      {picking && (
        <AffixSearchPicker
          options={pickerOptions}
          excludedValues={selectedValues}
          onSelect={handlePick}
          onCancel={() => setPicking(false)}
          placeholder={pickerPlaceholder}
          emptyMessage={pickerEmptyMessage}
        />
      )}
    </div>
  );
}

export function GearPlanEditForm({
  plan,
  slotOptions,
  catalog,
  onChange,
}: GearPlanEditFormProps) {
  const { t } = useTranslation();
  const labelOptions = slotLabelOptions(slotOptions, plan.slot);
  const derived = derivedGearMeta(catalog, plan);
  const { categorySlug } = derived;
  const affixOptions = affixOptionsForCategorySlug(
    catalog.categoryBySlug,
    categorySlug,
  );
  const pickerOptions = useMemo(
    () => flatAffixPickerOptions(affixOptions, t),
    [affixOptions, t],
  );
  const baseOptions = baseEntriesForCategorySlug(
    catalog.categoryBySlug,
    categorySlug,
  );

  // Debug snapshot for correlating category resolution with affix picker
  // contents when catalog issues need investigation.
  useEffect(() => {
    const categorySize = catalog.categoryBySlug.size;
    const catalogHit = catalog.categoryBySlug.has(categorySlug);
    const sourceTypes = new Set<string>();
    const generationTypes = new Set<string>();
    for (const option of affixOptions) {
      sourceTypes.add(option.sourceType);
      generationTypes.add(option.generationType);
    }
    const previewAffix = affixOptions.slice(0, 2).map((option) => ({
      sourceType: option.sourceType,
      generationType: option.generationType,
      modFamily: option.modFamily,
      template: option.template,
    }));
    const previewPicker = pickerOptions.slice(0, 2).map((row) => ({
      value: row.value,
      label: row.label,
    }));
    appLog.debug("bd-ui-gear", "affix.picker.snapshot", {
      slot: plan.slot,
      planCategorySlug: plan.categorySlug ?? null,
      derivedCategorySlug: categorySlug,
      derivedCategory: derived.category,
      derivedGroup: derived.group,
      missingRefs: derived.missingRefs.length,
      catalogCategorySize: categorySize,
      catalogHit,
      affixOptionsCount: affixOptions.length,
      pickerOptionsCount: pickerOptions.length,
      baseOptionsCount: baseOptions.length,
      sourceTypes: [...sourceTypes],
      generationTypes: [...generationTypes],
      previewAffix,
      previewPicker,
    });
  }, [
    plan.slot,
    plan.categorySlug,
    categorySlug,
    derived.category,
    derived.group,
    derived.missingRefs.length,
    catalog.categoryBySlug,
    affixOptions,
    pickerOptions,
    baseOptions.length,
  ]);

  const applySlot = (slot: string) => {
    const nextLabels = slotLabelOptions(slotOptions, slot);
    const keepOption = nextLabels.find(
      (option) => option.categorySlug === categorySlug,
    );
    const nextOption = keepOption ?? nextLabels[0];
    if (!nextOption) {
      onChange({
        ...plan,
        slot,
        categorySlug: undefined,
        baseRefs: [],
        affixes: [],
      });
      return;
    }
    const allowedSlugs = new Set(
      baseEntriesForCategorySlug(
        catalog.categoryBySlug,
        nextOption.categorySlug,
      ).map((entry) => entry.itemSlug),
    );
    onChange({
      ...plan,
      slot: nextOption.slot,
      categorySlug: nextOption.categorySlug,
      baseRefs: plan.baseRefs.filter((slug) => allowedSlugs.has(slug)),
      affixes:
        nextOption.categorySlug === categorySlug ? plan.affixes : [],
    });
  };

  const applyCategorySlug = (newCategorySlug: string) => {
    const option = findSlotOptionBySlug(slotOptions, plan.slot, newCategorySlug);
    if (!option) {
      onChange({
        ...plan,
        categorySlug: undefined,
        baseRefs: [],
        affixes: [],
      });
      return;
    }
    const allowedSlugs = new Set(
      baseEntriesForCategorySlug(
        catalog.categoryBySlug,
        option.categorySlug,
      ).map((entry) => entry.itemSlug),
    );
    onChange({
      ...plan,
      slot: option.slot,
      categorySlug: option.categorySlug,
      baseRefs: plan.baseRefs.filter((slug) => allowedSlugs.has(slug)),
      affixes: option.categorySlug === categorySlug ? plan.affixes : [],
    });
  };

  // Per-affix opaque key. Used both to dedupe the "Add" picker and to map
  // chip labels back to the catalog row for display.
  const selectedValues = plan.affixes.map((affix) =>
    affixPickerValue(affix, pickerOptions),
  );
  const chipLabels = plan.affixes.map((_affix, idx) => {
    const value = selectedValues[idx];
    if (value.startsWith(LEGACY_KEY_PREFIX)) {
      return null;
    }
    return pickerOptions.find((row) => row.value === value)?.label ?? null;
  });
  const upgradeAffixIndex = plan.upgradeByAffix
    ? plan.affixes.findIndex((affix) =>
        sameAffixIdentity(affix, plan.upgradeByAffix),
      )
    : -1;

  return (
    <div className="bd-gear-plan-edit">
      <div className="bd-gear-plan-meta bd-detail-grid">
        <label className="bd-field">
          <span>{t("gear.fieldSlot")}</span>
          <select value={plan.slot} onChange={(event) => applySlot(event.target.value)}>
            {GEAR_SLOT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(`characterOptions.gearSlot.${option.value}`, option.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>{t("gear.fieldLabel")}</span>
          <select
            value={categorySlug}
            onChange={(event) => applyCategorySlug(event.target.value)}
          >
            {labelOptions.length === 0 ? (
              <option value={categorySlug}>
                {categorySlug || t("gear.labelOptionFallback")}
              </option>
            ) : (
              labelOptions.map((option) => (
                <option
                  key={`${option.slot}-${option.categorySlug}`}
                  value={option.categorySlug}
                >
                  {option.label}
                </option>
              ))
            )}
          </select>
        </label>
        {isWeaponLikeSlot(plan.slot) && (
          <label className="bd-field">
            <span>{t("gear.fieldWeaponSet")}</span>
            <select
              value={weaponSetChoice(plan)}
              onChange={(event) =>
                onChange(
                  applyWeaponSetChoice(
                    plan,
                    event.target.value as WeaponSetChoice,
                  ),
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
        )}
      </div>

      <div className="bd-gear-plan-fields">
        {baseOptions.length > 0 && (
          <EditableMultiSelectField
            label={t("gear.fieldBaseLabel")}
            selected={plan.baseRefs}
            options={baseOptions.map((entry) => ({
              value: entry.itemSlug,
              label: entry.name,
            }))}
            onChange={(baseRefs) => onChange({ ...plan, baseRefs })}
            placeholder={t("gear.fieldBasePlaceholder")}
            emptyLabel={t("gear.fieldBaseEmpty")}
            modalTitle={t("gear.fieldBaseModalTitle")}
            emptyMessage={t("gear.fieldBaseEmptyMessage")}
          />
        )}
        <div className="bd-affix-section">
          <div className="bd-affix-section-header">
            <span className="bd-label bd-editable-field-label">
              {t("gear.fieldAffixLabel")}
            </span>
          </div>
          {/* Horizontal chip chain — single source of truth for affixes.
              Drag any chip to reorder; hover for ×; trailing pill toggles
              inline picker to add a new chip. The legacy modal multi-select
              picker was removed in I032-04 follow-up 7 redesign. */}
          <AffixChain
            affixes={plan.affixes}
            labels={chipLabels}
            emptyMessage={
              categorySlug
                ? t("gear.affixCardEmpty")
                : t("gear.fieldAffixEmptyMessageNoCategory")
            }
            legacyFallbackLabel={(modFamily) => fallbackAffixLabel(modFamily, t)}
            pickerOptions={pickerOptions}
            selectedValues={selectedValues}
            pickerPlaceholder={t("gear.fieldAffixPlaceholder")}
            pickerEmptyMessage={
              categorySlug
                ? t("gear.fieldAffixEmptyMessageWithCategory")
                : t("gear.fieldAffixEmptyMessageNoCategory")
            }
            addLabel={t("gear.addAffixLabel")}
            removeLabel={t("gear.affixCardRemove")}
            hasCategory={Boolean(categorySlug)}
            onReorder={(nextAffixes) =>
              onChange({ ...plan, affixes: nextAffixes })
            }
            onRemove={(removeIndex) => {
              const removed = plan.affixes[removeIndex];
              onChange({
                ...plan,
                affixes: plan.affixes.filter((_, idx) => idx !== removeIndex),
                upgradeByAffix: sameAffixIdentity(removed, plan.upgradeByAffix)
                  ? undefined
                  : plan.upgradeByAffix,
              });
            }}
            onAdd={(affix) =>
              onChange({ ...plan, affixes: [...plan.affixes, affix] })
            }
          />
          <label className="bd-field bd-affix-upgrade-driver">
            <span>{t("gear.fieldUpgradeDriver")}</span>
            <select
              value={upgradeAffixIndex >= 0 ? String(upgradeAffixIndex) : ""}
              disabled={plan.affixes.length === 0}
              onChange={(event) => {
                const value = event.target.value;
                const nextUpgrade =
                  value === "" ? undefined : plan.affixes[Number(value)];
                onChange({ ...plan, upgradeByAffix: nextUpgrade });
              }}
            >
              <option value="">{t("gear.upgradeDriverBase")}</option>
              {plan.affixes.map((affix, index) => (
                <option key={`${selectedValues[index]}-${index}`} value={index}>
                  {chipLabels[index] ??
                    `[legacy] ${fallbackAffixLabel(affix.modFamily, t)}`}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}

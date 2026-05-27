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
  ConversionFieldShell,
  useConversionDiagnostics,
} from "./ConversionDiagnosticsContext";
import { ConversionStatusBadge } from "./ConversionStatusBadge";
import { conversionAnchorId } from "./conversionDiagnostics";
import {
  affixOptionsForCategorySlug,
  baseEntriesForCategorySlug,
  derivedGearMeta,
  findSlotOptionBySlug,
  flatAffixPickerOptions,
  parseAffixOptionValue,
  pickBestLifeAffixPickerOption,
  pseudoAffixKindLabel,
  PSEUDO_AFFIX_MOD_FAMILY,
  resolveAffixPickerOption,
  slotLabelOptions,
  type AffixPickerOption,
  type GearCatalogIndex,
} from "./gearCatalogUtils";

interface GearPlanEditFormProps {
  plan: BuildGearPlan;
  slotOptions: GearSlotOption[];
  catalog: GearCatalogIndex;
  stageIndex?: number;
  gearIndex?: number;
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

function affixChipLabel(
  resolvedLabel: string | null,
  modFamily: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  if (resolvedLabel) {
    return resolvedLabel;
  }
  return t("gear.affixNeedChangeChip", {
    label: fallbackAffixLabel(modFamily, t),
  });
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

function isPseudoElementalDamageAffix(affix: BuildGearAffix): boolean {
  return (
    affix.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
    affix.pseudoAffix === "elemental_damage"
  );
}

function isPseudoAffix(affix: BuildGearAffix): boolean {
  return (
    affix.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
    Boolean(affix.pseudoAffix?.trim())
  );
}

function dedupePseudoElementalDamageAffixes(
  affixes: BuildGearAffix[],
): BuildGearAffix[] {
  let seen = false;
  const result: BuildGearAffix[] = [];
  for (const affix of affixes) {
    if (isPseudoElementalDamageAffix(affix)) {
      if (seen) {
        continue;
      }
      seen = true;
    }
    result.push(affix);
  }
  return result;
}

/**
 * Key prefix for legacy chips — affixes loaded from an older 1.0 build whose
 * `(modFamily, sourceType, template)` triple can't be resolved against the
 * current catalog. The prefix guarantees these values can't collide with real
 * picker values produced by {@link affixOptionValue}.
 */
const LEGACY_KEY_PREFIX = "legacy:";

function stripPseudoChipPrefix(label: string): string {
  return label.replace(/^\[PSEUDO\]\s*/i, "").trim();
}

function pseudoAffixDisplayLabel(
  affix: BuildGearAffix,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  const source = stripPseudoChipPrefix(
    affix.pseudoAffix
      ? pseudoAffixKindLabel(affix.pseudoAffix, t)
      : affix.draftSourceLabel?.trim() || affix.modFamily,
  );
  return t("gear.affixPseudoChip", { label: source });
}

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
  const resolved = resolveAffixPickerOption(affix, pickerOptions);
  if (resolved) {
    return resolved.value;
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
  needChangeChipLabel: (modFamily: string) => string;
  replacePromptTitle: string;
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
  issueClassForIndex?: (index: number) => string | undefined;
  statusPathForIndex?: (index: number) => string | undefined;
  onReorder: (next: BuildGearAffix[]) => void;
  onRemove: (index: number) => void;
  onAdd: (affix: BuildGearAffix) => void;
  onReplace: (index: number, affix: BuildGearAffix) => void;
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
  needChangeChipLabel,
  replacePromptTitle,
  pickerOptions,
  selectedValues,
  pickerPlaceholder,
  pickerEmptyMessage,
  addLabel,
  removeLabel,
  hasCategory,
  issueClassForIndex,
  statusPathForIndex,
  onReorder,
  onRemove,
  onAdd,
  onReplace,
}: AffixChainProps) {
  const { t } = useTranslation();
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
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const containerDropProps = getContainerProps();
  const dragging = dragIndex !== null;
  const pickerOpen = picking || replaceIndex !== null;

  const affixFromPickerValue = (value: string): BuildGearAffix | null => {
    const parsed = parseAffixOptionValue(value);
    if (!parsed) {
      return null;
    }
    const match = pickerOptions.find((row) => row.value === value);
    if (!match) {
      return null;
    }
    const pseudoAffix =
      match.option.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
      match.option.template.startsWith("pseudo:")
        ? match.option.template.slice("pseudo:".length)
        : undefined;
    const draftSourceLabel = pseudoAffix
      ? pseudoAffixKindLabel(pseudoAffix, t)
      : undefined;
    return {
      modFamily: match.option.modFamily,
      generationType: parsed.generationType,
      sourceType: parsed.sourceType,
      template: parsed.template,
      pseudoAffix,
      draftSourceLabel,
    };
  };

  const handlePickerSelect = (value: string) => {
    const nextAffix = affixFromPickerValue(value);
    if (!nextAffix) {
      return;
    }
    if (replaceIndex !== null) {
      onReplace(replaceIndex, nextAffix);
      setReplaceIndex(null);
    } else {
      onAdd(nextAffix);
      setPicking(false);
    }
  };

  const closePicker = () => {
    setPicking(false);
    setReplaceIndex(null);
  };

  const excludedForPicker =
    replaceIndex === null
      ? selectedValues
      : selectedValues.filter((_, index) => index !== replaceIndex);

  const showEmpty = affixes.length === 0 && !pickerOpen;

  return (
    <div
      className={dragging ? "bd-affix-chain bd-affix-chain--dragging" : "bd-affix-chain"}
      {...containerDropProps}
    >
      {affixes.map((affix, index) => {
        const resolvedLabel = labels[index];
        const isPseudo = isPseudoAffix(affix);
        const pendingConfirm = Boolean(
          affix.templateMatchPending && affix.draftSourceLabel?.trim(),
        );
        const needsChange = isPseudo || !resolvedLabel || pendingConfirm;
        const label =
          resolvedLabel ??
          (isPseudo
            ? pseudoAffixDisplayLabel(affix, t)
            : needChangeChipLabel(affix.modFamily));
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
              needsChange ? "bd-affix-chip--needs-change" : "",
              isPseudo ? "bd-affix-chip--pseudo" : "",
              pendingConfirm ? "bd-affix-chip--pending-confirm" : "",
              issueClassForIndex?.(index),
            ]
              .filter(Boolean)
              .join(" ")}
            {...dragProps}
            style={getDragStyle(index)}
            aria-grabbed={isDragging}
          >
            <button
              type="button"
              draggable={false}
              className="bd-affix-chip-body"
              title={`${label}${replacePromptTitle}`}
              onClick={() => {
                setReplaceIndex(index);
                setPicking(false);
              }}
              onMouseDown={(event) => {
                event.stopPropagation();
              }}
            >
              <span className="bd-affix-chip-label-row">
                {statusPathForIndex?.(index) ? (
                  <ConversionStatusBadge path={statusPathForIndex(index)!} />
                ) : null}
                <span className="bd-affix-chip-label">{label}</span>
              </span>
            </button>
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

      {!pickerOpen && hasCategory && (
        <button
          type="button"
          className="bd-affix-chip bd-affix-chip--add bd-btn-add"
          onClick={() => {
            setReplaceIndex(null);
            setPicking(true);
          }}
        >
          + {addLabel}
        </button>
      )}

      {pickerOpen && (
        <AffixSearchPicker
          options={pickerOptions}
          excludedValues={excludedForPicker}
          onSelect={handlePickerSelect}
          onCancel={closePicker}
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
  stageIndex,
  gearIndex,
  onChange,
}: GearPlanEditFormProps) {
  const { t } = useTranslation();
  const conv = useConversionDiagnostics();
  const gearPrefix =
    stageIndex !== undefined && gearIndex !== undefined
      ? `stages[${stageIndex}].gear[${gearIndex}]`
      : "";
  const categoryPath = `${gearPrefix}.categorySlug`;
  const upgradePath = `${gearPrefix}.upgradeByAffix`;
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

  const touchGear = (next: BuildGearPlan) => {
    if (gearPrefix) {
      conv?.clearPrefix(gearPrefix);
    }
    onChange(next);
  };

  const applySlot = (slot: string) => {
    const nextLabels = slotLabelOptions(slotOptions, slot);
    const keepOption = nextLabels.find(
      (option) => option.categorySlug === categorySlug,
    );
    const nextOption = keepOption ?? nextLabels[0];
    if (!nextOption) {
      touchGear({
        ...plan,
        slot,
        categorySlug: undefined,
        baseRefs: [],
        affixes: plan.affixes,
      });
      return;
    }
    const allowedSlugs = new Set(
      baseEntriesForCategorySlug(
        catalog.categoryBySlug,
        nextOption.categorySlug,
      ).map((entry) => entry.itemSlug),
    );
    touchGear({
      ...plan,
      slot: nextOption.slot,
      categorySlug: nextOption.categorySlug,
      baseRefs: plan.baseRefs.filter((slug) => allowedSlugs.has(slug)),
      affixes: plan.affixes,
    });
  };

  const applyCategorySlug = (newCategorySlug: string) => {
    const option = findSlotOptionBySlug(slotOptions, plan.slot, newCategorySlug);
    if (!option) {
      touchGear({
        ...plan,
        categorySlug: undefined,
        baseRefs: [],
        affixes: plan.affixes,
      });
      return;
    }
    const allowedSlugs = new Set(
      baseEntriesForCategorySlug(
        catalog.categoryBySlug,
        option.categorySlug,
      ).map((entry) => entry.itemSlug),
    );
    touchGear({
      ...plan,
      slot: option.slot,
      categorySlug: option.categorySlug,
      baseRefs: plan.baseRefs.filter((slug) => allowedSlugs.has(slug)),
      affixes: plan.affixes,
    });
  };

  // Per-affix opaque key. Used both to dedupe the "Add" picker and to map
  // chip labels back to the catalog row for display.
  const selectedValues = plan.affixes.map((affix) =>
    affixPickerValue(affix, pickerOptions),
  );
  const chipLabels = plan.affixes.map((affix, idx) => {
    if (isPseudoAffix(affix)) {
      return pseudoAffixDisplayLabel(affix, t);
    }
    if (affix.templateMatchPending && affix.draftSourceLabel?.trim()) {
      return t("gear.affixPendingConfirmChip", {
        source: affix.draftSourceLabel,
      });
    }
    const value = selectedValues[idx];
    if (value.startsWith(LEGACY_KEY_PREFIX)) {
      return null;
    }
    return (
      pickerOptions.find((row) => row.value === value)?.label ??
      resolveAffixPickerOption(affix, pickerOptions)?.label ??
      null
    );
  });
  const catalogTemplateLabel = (affix: BuildGearAffix) =>
    resolveAffixPickerOption(affix, pickerOptions)?.label ??
    affix.template ??
    affix.modFamily;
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
        {gearPrefix ? (
        <ConversionFieldShell path={categoryPath} className="bd-field">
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
        </ConversionFieldShell>
        ) : (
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
        )}
        {isWeaponLikeSlot(plan.slot) && (
          <label className="bd-field">
            <span>{t("gear.fieldWeaponSet")}</span>
            <select
              value={weaponSetChoice(plan)}
              onChange={(event) =>
                touchGear(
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
          gearPrefix ? (
          <ConversionFieldShell
            path={`${gearPrefix}.baseRefs`}
            className="bd-conv-field-block"
          >
          <EditableMultiSelectField
            label={t("gear.fieldBaseLabel")}
            labelExtra={
              <ConversionStatusBadge path={`${gearPrefix}.baseRefs`} />
            }
            selected={plan.baseRefs}
            options={baseOptions.map((entry) => ({
              value: entry.itemSlug,
              label: entry.name,
            }))}
            onChange={(baseRefs) => touchGear({ ...plan, baseRefs })}
            placeholder={t("gear.fieldBasePlaceholder")}
            emptyLabel={t("gear.fieldBaseEmpty")}
            modalTitle={t("gear.fieldBaseModalTitle")}
            emptyMessage={t("gear.fieldBaseEmptyMessage")}
          />
          </ConversionFieldShell>
          ) : (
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
          )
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
            needChangeChipLabel={(modFamily) =>
              t("gear.affixNeedChangeChip", {
                label: fallbackAffixLabel(modFamily, t),
              })
            }
            replacePromptTitle={t("gear.affixReplacePromptTitle")}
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
            issueClassForIndex={
              gearPrefix
                ? (index) =>
                    conv?.prefixClassName(`${gearPrefix}.affixes[${index}]`)
                : undefined
            }
            statusPathForIndex={
              gearPrefix
                ? (index) => {
                    const affix = plan.affixes[index];
                    if (!affix) {
                      return undefined;
                    }
                    const paths = [
                      `${gearPrefix}.affixes[${index}].template`,
                      `${gearPrefix}.affixes[${index}].modFamily`,
                      `${gearPrefix}.affixes[${index}].sourceType`,
                    ];
                    for (const path of paths) {
                      if (conv?.severityForPath(path)) {
                        return path;
                      }
                    }
                    return paths[0];
                  }
                : undefined
            }
            onReorder={(nextAffixes) => {
              appLog.info("bd-ui-dnd", "affix.reorder", {
                count: nextAffixes.length,
                modFamilies: nextAffixes.map((affix) => affix.modFamily),
              });
              touchGear({ ...plan, affixes: nextAffixes });
            }}
            onRemove={(removeIndex) => {
              const removed = plan.affixes[removeIndex];
              touchGear({
                ...plan,
                affixes: plan.affixes.filter((_, idx) => idx !== removeIndex),
                upgradeByAffix: sameAffixIdentity(removed, plan.upgradeByAffix)
                  ? undefined
                  : plan.upgradeByAffix,
              });
            }}
            onAdd={(affix) =>
              touchGear({ ...plan, affixes: [...plan.affixes, affix] })
            }
            onReplace={(replaceIndex, affix) => {
              const previous = plan.affixes[replaceIndex];
              const nextAffixes = [...plan.affixes];
              nextAffixes[replaceIndex] = {
                ...affix,
                templateMatchPending: undefined,
                draftSourceLabel: affix.pseudoAffix
                  ? affix.draftSourceLabel
                  : undefined,
              };
              touchGear({
                ...plan,
                affixes: nextAffixes,
                upgradeByAffix: sameAffixIdentity(previous, plan.upgradeByAffix)
                  ? affix
                  : plan.upgradeByAffix,
                candidateUpgradeByAffix: sameAffixIdentity(
                  previous,
                  plan.candidateUpgradeByAffix,
                )
                  ? affix
                  : plan.candidateUpgradeByAffix,
              });
            }}
          />
          {plan.affixes.some((affix) => affix.templateMatchPending) && (
            <div className="bd-template-confirm-list">
              {plan.affixes.map((affix, index) =>
                affix.templateMatchPending && affix.template ? (
                  <div
                    key={`template-confirm-${index}`}
                    className="bd-upgrade-candidate-hint"
                  >
                    <p>
                      {(() => {
                        const sourceLabel =
                          affix.draftSourceLabel?.trim() || affix.modFamily;
                        const linkedPseudo = plan.affixes.find(
                          (candidate, candidateIndex) =>
                            candidateIndex !== index &&
                            candidate.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
                            candidate.pseudoAffix === "elemental_damage" &&
                            candidate.draftSourceLabel?.trim() === sourceLabel,
                        );
                        return t("draftConversion.templateCandidateHint", {
                          source: sourceLabel,
                          template: catalogTemplateLabel(affix),
                          with: linkedPseudo
                            ? t("draftConversion.templateCandidateWith", {
                                label: pseudoAffixDisplayLabel(linkedPseudo, t),
                              })
                            : "",
                        });
                      })()}
                    </p>
                    <button
                      type="button"
                      className="bd-btn-secondary"
                      onClick={() => {
                        const resolved =
                          pickBestLifeAffixPickerOption(affix, pickerOptions) ??
                          resolveAffixPickerOption(affix, pickerOptions);
                        const nextAffixes = [...plan.affixes];
                        nextAffixes[index] = resolved
                          ? {
                              modFamily: resolved.option.modFamily,
                              generationType: resolved.option.generationType,
                              sourceType: resolved.option.sourceType,
                              template: resolved.option.template,
                              templateMatchPending: undefined,
                              draftSourceLabel: undefined,
                            }
                          : {
                              ...affix,
                              templateMatchPending: undefined,
                              draftSourceLabel: undefined,
                            };
                        const sourceLabel =
                          affix.draftSourceLabel?.trim() || affix.modFamily;
                        const hasAnyElementalPseudo = nextAffixes.some(
                          isPseudoElementalDamageAffix,
                        );
                        if (!hasAnyElementalPseudo) {
                          nextAffixes.push({
                            modFamily: PSEUDO_AFFIX_MOD_FAMILY,
                            generationType: "prefix",
                            sourceType: "normal",
                            template: "pseudo:elemental_damage",
                            pseudoAffix: "elemental_damage",
                            draftSourceLabel: sourceLabel,
                          });
                        }
                        touchGear({
                          ...plan,
                          affixes: dedupePseudoElementalDamageAffixes(
                            nextAffixes,
                          ),
                        });
                      }}
                    >
                      {t("draftConversion.templateCandidateConfirm")}
                    </button>
                  </div>
                ) : null,
              )}
            </div>
          )}
          {plan.candidateUpgradeByAffix && !plan.upgradeByAffix && (
            <div
              id={conversionAnchorId(upgradePath)}
              className={[
                "bd-upgrade-candidate-hint",
                conv?.fieldClassName(upgradePath),
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <p>
                {t("draftConversion.upgradeCandidateHint", {
                  label:
                    chipLabels[
                      plan.affixes.findIndex((affix) =>
                        sameAffixIdentity(affix, plan.candidateUpgradeByAffix),
                      )
                    ] ??
                    plan.candidateUpgradeByAffix.modFamily,
                })}
              </p>
              <div className="bd-upgrade-candidate-actions">
                <button
                  type="button"
                  className="bd-btn-secondary"
                  onClick={() =>
                    touchGear({
                      ...plan,
                      upgradeByAffix: plan.candidateUpgradeByAffix,
                      candidateUpgradeByAffix: undefined,
                    })
                  }
                >
                  {t("draftConversion.upgradeCandidateConfirm")}
                </button>
                <button
                  type="button"
                  className="bd-btn-secondary"
                  onClick={() =>
                    touchGear({
                      ...plan,
                      candidateUpgradeByAffix: undefined,
                    })
                  }
                >
                  {t("draftConversion.upgradeCandidateDismiss")}
                </button>
              </div>
            </div>
          )}
          {gearPrefix ? (
          <ConversionFieldShell path={upgradePath}>
          <label className="bd-field bd-affix-upgrade-driver">
            <span>{t("gear.fieldUpgradeDriver")}</span>
            <select
              value={upgradeAffixIndex >= 0 ? String(upgradeAffixIndex) : ""}
              disabled={plan.affixes.length === 0}
              onChange={(event) => {
                const value = event.target.value;
                const nextUpgrade =
                  value === "" ? undefined : plan.affixes[Number(value)];
                touchGear({ ...plan, upgradeByAffix: nextUpgrade });
              }}
            >
              <option value="">{t("gear.upgradeDriverBase")}</option>
              {plan.affixes.map((affix, index) => (
                <option key={`${selectedValues[index]}-${index}`} value={index}>
                  {affixChipLabel(chipLabels[index], affix.modFamily, t)}
                </option>
              ))}
            </select>
          </label>
          </ConversionFieldShell>
          ) : (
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
                  {affixChipLabel(chipLabels[index], affix.modFamily, t)}
                </option>
              ))}
            </select>
          </label>
          )}
        </div>
      </div>
    </div>
  );
}

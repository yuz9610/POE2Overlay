import type { EquipmentRecommendation } from "../../api/tauri";
import { appLog } from "../../shared/appLog";
import type { BuildGearAffix, BuildGearPlan } from "../../types";

export function gearAffixTierKey(affix: BuildGearAffix): string {
  return `${affix.modFamily}|${affix.generationType}|${affix.template ?? ""}|${affix.sourceType ?? ""}|${affix.pseudoAffix ?? ""}`;
}

export function buildAffixTierByKey(
  gear: BuildGearPlan,
  recommendation: EquipmentRecommendation | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  gear.affixes.forEach((affix, index) => {
    const tierLabel = recommendation?.affixes[index]?.tierLabel;
    if (tierLabel) {
      map.set(gearAffixTierKey(affix), tierLabel);
    }
  });
  return map;
}

/** Log affixes that returned no tier from Rust (see `overlay-rust-catalog` in overlay.log). */
export function logMissingGearAffixTiers(
  gearPlans: BuildGearPlan[],
  recommendations: Record<string, EquipmentRecommendation>,
  characterLevel: number | undefined,
): void {
  if (characterLevel === undefined) {
    return;
  }
  for (const gear of gearPlans) {
    const recommendation = recommendations[gear.id];
    if (!recommendation) {
      continue;
    }
    gear.affixes.forEach((affix, index) => {
      if (recommendation.affixes[index]?.tierLabel) {
        return;
      }
      appLog.debug("overlay-equipment-tier", "affix.tier.missing", {
        gearId: gear.id,
        categorySlug: gear.categorySlug,
        characterLevel,
        affixKey: gearAffixTierKey(affix),
        modFamily: affix.modFamily,
        generationType: affix.generationType,
        template: affix.template,
        pseudoAffix: affix.pseudoAffix,
        group: recommendation.group,
        category: recommendation.category,
      });
    });
    if (gear.upgradeByAffix && !recommendation.upgradeAffix?.tierLabel) {
      appLog.debug("overlay-equipment-tier", "upgradeAffix.tier.missing", {
        gearId: gear.id,
        categorySlug: gear.categorySlug,
        characterLevel,
        modFamily: gear.upgradeByAffix.modFamily,
        template: gear.upgradeByAffix.template,
        pseudoAffix: gear.upgradeByAffix.pseudoAffix,
      });
    }
  }
}

import { getEquipmentRecommendation, type EquipmentRecommendation } from "../../api/tauri";
import type { BuildGearPlan } from "../../types";

const recommendationCache = new Map<string, Promise<EquipmentRecommendation>>();

function recommendationCacheKey(gear: BuildGearPlan, characterLevel: number) {
  return `${characterLevel}:${JSON.stringify(gear)}`;
}

export function affixClassName(generationType: string) {
  const normalized = generationType.trim().toLowerCase();
  const isPrefix = normalized === "prefix" || generationType === "前綴";
  return isPrefix
    ? "build-card__affix build-card__affix--prefix"
    : "build-card__affix build-card__affix--suffix";
}

export function loadGearRecommendation(
  gear: BuildGearPlan,
  characterLevel: number,
): Promise<EquipmentRecommendation> {
  const key = recommendationCacheKey(gear, characterLevel);
  const cached = recommendationCache.get(key);
  if (cached) {
    return cached;
  }

  const pending = getEquipmentRecommendation(gear, characterLevel);
  recommendationCache.set(key, pending);
  void pending.catch(() => {
    if (recommendationCache.get(key) === pending) {
      recommendationCache.delete(key);
    }
  });
  return pending;
}

export function affixRecommendationMap(
  recommendation: EquipmentRecommendation | undefined,
) {
  return new Map(
    recommendation?.affixes.map((affix) => [affix.modFamily, affix]) ?? [],
  );
}

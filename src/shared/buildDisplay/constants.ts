import type { ModifierSourceType } from "../../types";

export const PSEUDO_AFFIX_MOD_FAMILY = "MobalyticsPseudo";

export const BUILD_DISPLAY_MODIFIER_SOURCES: readonly ModifierSourceType[] = [
  "normal",
  "essence",
  "perfect_essence",
] as const;

const SOURCE_TYPE_I18N_KEY: Record<ModifierSourceType, string> = {
  normal: "normal",
  essence: "essence",
  perfect_essence: "perfectEssence",
  desecrated: "desecrated",
};

export function modifierSourceI18nKey(sourceType: ModifierSourceType): string {
  return SOURCE_TYPE_I18N_KEY[sourceType] ?? sourceType;
}

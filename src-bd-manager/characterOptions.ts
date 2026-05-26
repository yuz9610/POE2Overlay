export const BUILD_LANGUAGE_OPTIONS = [
  { value: "zh-CN", label: "中文（简体）" },
  { value: "zh-TW", label: "中文（繁體）" },
  { value: "en", label: "English" },
] as const;

/** PoE2 基底職業（繁中，與 build JSON 慣例一致）。 */
export const BUILD_CLASS_OPTIONS = [
  "遊俠",
  "女獵手",
  "僧侶",
  "女巫",
  "傭兵",
  "女術者",
] as const;

/** 昇華（繁中）；可多選，升級 BD 常留空。 */
export const BUILD_ASCENDANCY_OPTIONS = [
  "銳眼",
  "追獵者",
  "亞馬遜",
  "儀式師",
  "Invoker",
  "Acolyte of Chayula",
  "地獄師",
  "血法師",
  "戰術家",
  "獵巫人",
  "風暴編織者",
  "時空幻術師",
] as const;

export const GEAR_SLOT_OPTIONS = [
  { value: "weapon", label: "武器（weapon）" },
  { value: "offhand", label: "副手（offhand）" },
  { value: "quiver", label: "箭袋（quiver）" },
  { value: "helm", label: "頭盔（helm）" },
  { value: "body", label: "胸甲（body）" },
  { value: "gloves", label: "手套（gloves）" },
  { value: "boots", label: "鞋子（boots）" },
  { value: "ring", label: "戒指（ring）" },
  { value: "amulet", label: "項鍊（amulet）" },
  { value: "belt", label: "腰帶（belt）" },
] as const;

export type WeaponSetChoice = "none" | "set1" | "set2";

export const WEAPON_SET_OPTIONS: { value: WeaponSetChoice; label: string }[] = [
  { value: "none", label: "無（預設 Set1）" },
  { value: "set1", label: "武器套裝 Set1" },
  { value: "set2", label: "武器套裝 Set2" },
];

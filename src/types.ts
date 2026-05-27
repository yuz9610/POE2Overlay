export interface AreaReward {
  label: string;
  text: string;
  priority: string;
  taskId?: string;
  completed?: boolean;
}

export interface CollectionTaskItem {
  id: string;
  section: string;
  area: string;
  label: string;
  text: string;
  completed: boolean;
}

export interface AreaEvent {
  area: string;
  areaLevel?: number | null;
  section?: string | null;
  hint: string;
  extraHint: string;
  rewards: AreaReward[];
  hasCustomHint: boolean;
  timestamp: string;
  isTown: boolean;
  previousMap?: string | null;
  catalogEditMapName?: string | null;
}

export interface AreaCatalogDevEditRequest {
  mode: "map" | "town";
  currentArea: string;
  previousMap?: string | null;
  hint: string;
  rewards: Array<{
    label: string;
    text: string;
    priority: string;
  }>;
}

export interface ClientLogEvent {
  line: string;
  timestamp: string;
}

/** One newly tailed Client.txt line (any content); used for health staleness. */
export interface ClientTxtActivity {
  timestamp: string;
}

export interface CharacterInfo {
  name: string;
  className: string;
  level: number;
  timestamp: string;
}

export type { FlaskReminderConfig, GemReminderConfig } from "./reminders/types";

export interface AppSettings {
  clientTxtPath: string;
  showWhenNoHint: boolean;
  opacity: number;
  devMode: boolean;
  windowState?: WindowState | null;
  overlayHotkeyEnabled: boolean;
  overlayHotkey: string;
  compactAreaHintEnabled: boolean;
  compactAreaHintDurationMs: number;
  compactMode?: boolean;
  compactBallState?: WindowState | null;
  compactOverlayAnchorOffset?: CompactOverlayAnchorOffset | null;
  /** Unified locale: drives both catalog data display AND UI chrome i18n.
   *  Undefined means runtime default (zh-TW). */
  locale?: CatalogLocaleId;
  /** @deprecated Merged into `locale` (I030-08 follow-up); kept for backward
   *  compatibility when older settings files still carry this field. */
  language?: UiLocaleId;
}

/** UI chrome locale for any binary (Overlay / BD Manager / Catalog Dev). */
export type UiLocaleId = "zh-TW" | "zh-CN" | "en";

/** Standalone settings file for the BD Manager binary. `language` is the
 *  unified UI locale (BD Manager currently has no catalog data display). */
export interface BdManagerSettings {
  language?: UiLocaleId;
}

/** Standalone settings file for the Catalog Dev binary. `language` is the
 *  unified locale: drives both UI chrome AND catalog browse display. */
export interface CatalogDevSettings {
  language?: UiLocaleId;
}

export interface CompactOverlayAnchorOffset {
  x: number;
  y: number;
}

export interface OverlayHotkeyStatus {
  enabled: boolean;
  shortcut: string;
  registered: boolean;
  error?: string | null;
}

export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BuildSource {
  site: string;
  author: string;
  url: string;
  updatedAt: string;
}

export interface BuildCharacter {
  classes: string[];
  ascendancies: string[];
}

export interface BuildExtraHint {
  /** Stable area id (poe2db page slug), e.g. `Clearfell`. */
  areaRef: string;
  hint: string;
}

/**
 * Stable English `source_type` of a modifier as ingested by the catalog
 * pipeline (`scripts/poe2db/Fetch-Modifiers.ps1`). BD Manager surfaces three
 * of these (normal / essence / perfect_essence) in the affix sub-tab picker;
 * `desecrated` is kept in the type for forward-compatibility but is not
 * currently selectable from the BD Manager UI.
 */
export type ModifierSourceType =
  | "normal"
  | "essence"
  | "perfect_essence"
  | "desecrated";

export interface BuildGearAffix {
  /** Modifier family id (catalog stable id, English), e.g. `PhysicalDamage`. */
  modFamily: string;
  /** `"prefix"` or `"suffix"` (Build JSON 1.0). */
  generationType: string;
  /**
   * Templatized `mod_text` (numeric ranges + bare numbers collapsed to `#`)
   * identifying the specific "詞綴" within `modFamily`. Optional for backward
   * compatibility with 1.0 builds saved before I032-04 follow-up 4. BD Manager
   * writes this when the player picks an affix from the templated picker so
   * one `modFamily` expanding into multiple templates (e.g. Wand
   * `WeaponDamageTypePrefix` → spell / fire / cold / lightning variants)
   * stays distinguishable on reload. Persisted as the locale-stable Catalog
   * template string (matches `GearAffixOption.template`).
   */
  template?: string;
  /**
   * Modifier `source_type` (`normal` / `essence` / `perfect_essence` /
   * `desecrated`). Optional for backward compatibility with existing 1.0
   * JSON. BD Manager writes this when the player picks an affix from the
   * sub-tab grouped picker, so the same `modFamily` reachable via multiple
   * sources (e.g. `ColdDamage` from `normal` vs `essence` on Sceptres) stays
   * distinguishable.
   */
  sourceType?: ModifierSourceType;
  /**
   * Set by draft conversion on low-confidence template matches; clear after
   * the user confirms the suggested catalog template in BD Manager.
   */
  templateMatchPending?: boolean;
  /** Draft/guide label preserved when `templateMatchPending` (display only). */
  draftSourceLabel?: string;
  /**
   * Mobalytics / guide shorthand slug (`life`, `evasion`, …). Conversion-only
   * placeholder until the user picks a catalog affix in BD Manager. Stripped on
   * save/publish; publish is blocked while present.
   */
  pseudoAffix?: string;
}

export type BuildWeaponSet = "set1" | "set2";

export interface BuildGearPlan {
  id: string;
  /** `weapon` / `offhand` / `helm` / `body` / `gloves` / `boots` / `ring` / `amulet` / `belt` / `quiver`. */
  slot: string;
  /**
   * Stable category key (poe2db page slug, e.g. `Bows`, `Body_Armours`, `Rings`).
   * Optional for backward compatibility with existing 1.0 JSON. When present,
   * BD Manager uses it as the authoritative label/category lookup so the
   * user's choice survives empty `baseRefs` and locale switches.
   */
  categorySlug?: string;
  /** Item base ids (catalog `item_slug`, e.g. `Bows|Crude_Bow`). */
  baseRefs: string[];
  affixes: BuildGearAffix[];
  /**
   * Optional upgrade driver for cases where the build should replace the
   * usual base progression with a specific affix tier target. When present,
   * Overlay still uses `categorySlug` / `baseRefs` to know the item category,
   * but the equipment title says to look for this affix's best current tier
   * instead of naming the next base.
   */
  upgradeByAffix?: BuildGearAffix;
  /** Set by draft conversion when AI marked an upgrade-target affix; confirm in BD Manager. */
  candidateUpgradeByAffix?: BuildGearAffix;
  categorySlugSource?: string;
  weaponSet?: BuildWeaponSet;
}

export interface BuildSkillLink {
  /** Gem ids (catalog `slug`, e.g. `Lightning_Arrow`). */
  gemRefs: string[];
  weaponSet?: BuildWeaponSet;
}

/** Build JSON 1.0 represents every skill link as a `BuildSkillLink` object. */
export type BuildSkillLinkEntry = BuildSkillLink;

export interface BuildPassivePlan {
  type: string;
  name: string;
  note?: string;
}

export interface BuildStageAttributes {
  strength: number;
  dexterity: number;
  intelligence: number;
}

export interface BuildPassivePoints {
  total: number;
  weaponSet1?: number;
  weaponSet2?: number;
}

export interface BuildStageTextSection {
  title: string;
  items: string[];
  targetStageId?: string;
}

export interface BuildStageTransitionBucket {
  level: number;
  gemRefs: string[];
}

export interface BuildStageTransition {
  attributes?: {
    from: string;
    to: string;
    delta: string;
  };
  supports: BuildStageTransitionBucket[];
  skills: BuildStageTransitionBucket[];
  spirits: BuildStageTransitionBucket[];
}

export interface BuildStage {
  id: string;
  label: string;
  levelRange: number[];
  skillLinks: BuildSkillLinkEntry[];
  /** Gem slugs (poe2db page slug). */
  mainSkillRefs?: string[];
  passivePoints?: BuildPassivePoints;
  passives: BuildPassivePlan[];
  gear?: BuildGearPlan[];
  gearSameAsPrevious?: boolean;
  /** Skill transition needed to enter this stage (computed by BD Manager). */
  transition?: BuildStageTransition | BuildStageTextSection[];
  notes?: BuildStageTextSection[];
}

/** Build JSON schema version supported by Overlay / BD Manager runtime. */
export const SUPPORTED_BUILD_SCHEMA_VERSION = "1.0";

export interface BuildInfo {
  /** Must be `"1.0"` (Build JSON 1.0). */
  schemaVersion: typeof SUPPORTED_BUILD_SCHEMA_VERSION;
  id: string;
  name: string;
  gameVersion: string;
  language: string;
  source?: BuildSource | null;
  character?: BuildCharacter | null;
  tags: string[];
  overview: string;
  stages: BuildStage[];
  extraHints: BuildExtraHint[];
}

export interface BuildDraftMeta {
  createdAt: string;
  promptVersion: string;
  status: string;
  notes: string;
}

export interface BuildDraftSkillLink {
  text: string;
  weaponSet?: BuildWeaponSet;
}

export interface BuildDraftGearAffix {
  label: string;
  upgradeTarget?: boolean;
}

export interface BuildDraftGear {
  id: string;
  slot: string;
  label: string;
  category?: string;
  bases: string[];
  affixes: BuildDraftGearAffix[];
  weaponSet?: BuildWeaponSet;
}

export interface BuildDraftStage {
  id: string;
  label: string;
  levelRange: [number, number];
  skillLinks: BuildDraftSkillLink[];
  mainSkills: string[];
  gear: BuildDraftGear[];
  gearSameAsPrevious?: boolean;
  notes: string[];
}

export interface ImportBuildStats {
  promptVersion: string;
  stageCount: number;
  skillLinkCount: number;
  gearCount: number;
  affixCount: number;
  warnings: string[];
}

export interface BuildDraft {
  schemaVersion: "draft-1";
  id: string;
  name: string;
  gameVersion: string;
  language: string;
  source: BuildSource;
  character: BuildCharacter;
  tags: string[];
  overview: string;
  draft: BuildDraftMeta;
  stages: BuildDraftStage[];
}

export type BuildManagerKind = "draft" | "published";

export interface ImportBuildResult {
  kind: BuildManagerKind;
  fileName: string;
  savedPath: string;
  stats?: ImportBuildStats;
}

export interface BuildDraftConversionSummary {
  matched: number;
  lowConfidence: number;
  unmatched: number;
  errors: number;
}

export type BuildDraftConversionStatus =
  | "matched"
  | "lowConfidence"
  | "unmatched";

export type BuildDraftConversionDiagnosticStatus =
  | BuildDraftConversionStatus
  | "baseMatch"
  | "categoryHint"
  | "none"
  | "sourceTypeUnresolved"
  | "upgradeTargetUnresolved"
  | "pseudoAffix";

export interface BuildDraftConversionDiagnostic {
  severity: "info" | "warning" | "error";
  status: BuildDraftConversionDiagnosticStatus;
  domain: string;
  path: string;
  input: string;
  matchedRef?: string | null;
  label?: string | null;
  message: string;
}

export interface BuildDraftConversionResult {
  buildFile: string;
  outputFile: string;
  candidate: BuildInfo;
  diagnostics: BuildDraftConversionDiagnostic[];
  summary: BuildDraftConversionSummary;
}

export interface BuildDraftPublishResult {
  fileName: string;
  savedPath: string;
}

export interface WatcherStatus {
  state: "running" | "retrying" | "stopped";
  message: string;
}

export interface DismissedReminders {
  dismissedFlaskLevels: number[];
  dismissedGemSkillLevels: number[];
}

export interface ProfileSummary {
  name: string;
  className: string;
  level: number;
  lastSeen: string;
  buildFile: string;
  active: boolean;
}

export interface ProfilesState {
  activeProfileName: string;
  activeBuildFile: string;
  profiles: ProfileSummary[];
}

export interface ProcessStats {
  cpuPercent: number;
  memoryMb: number;
}

export interface AreaCatalogRewardSummary {
  label: string;
  text: string;
  priority: string;
}

export interface AreaCatalogEntrySummary {
  name: string;
  /** Stable area id (poe2db page slug). Used by Build JSON 1.0 `areaRef`. */
  stableId: string;
  section: string;
  sectionOrder: number;
  order: number;
  isTown: boolean;
  hint: string;
  townHint: string;
  rewards: AreaCatalogRewardSummary[];
}

export interface AreasCatalogSummary {
  areas: AreaCatalogEntrySummary[];
}

export type CatalogFetchDomainId = "areas" | "skills" | "item-bases" | "modifiers";

export type CatalogLocaleId = "zh-TW" | "zh-CN" | "en";

export type CatalogDevBrowseDomainId = CatalogFetchDomainId;
export type CatalogDevBrowseSource = "runtime" | "candidate";

export interface CatalogDevBrowseRequest {
  domain: CatalogDevBrowseDomainId;
  locale: CatalogLocaleId;
  source?: CatalogDevBrowseSource;
}

export interface CatalogDevBrowseEntry {
  id: string;
  displayName: string;
  sectionId?: string;
  sectionLabel?: string;
  groupPath?: string[];
  subtitle?: string;
  order: number;
  isTown: boolean;
  pending: boolean;
}

export interface CatalogDevBrowseSummary {
  domain: CatalogDevBrowseDomainId;
  locale: CatalogLocaleId;
  source: CatalogDevBrowseSource;
  dbPath: string;
  entries: CatalogDevBrowseEntry[];
}

export interface CatalogDevBrowseDetailRequest {
  domain: CatalogDevBrowseDomainId;
  locale: CatalogLocaleId;
  entryId: string;
  sectionId?: string;
  source?: CatalogDevBrowseSource;
}

export interface CatalogDevBrowseField {
  key: string;
  label: string;
  value: string;
}

export interface CatalogDevBrowseDetail {
  domain: CatalogDevBrowseDomainId;
  locale: CatalogLocaleId;
  source: CatalogDevBrowseSource;
  dbPath: string;
  entryId: string;
  displayName: string;
  fields: CatalogDevBrowseField[];
  localized: Record<string, Record<string, string>>;
}

export interface StartCatalogFetchRequest {
  smoke: boolean;
  retryFailed?: boolean;
  domains?: CatalogFetchDomainId[];
  locales?: CatalogLocaleId[];
}

export interface ClearPoe2dbStagingRequest {
  domains?: CatalogFetchDomainId[];
}

export interface CatalogFetchStatus {
  state: string;
  mode: string;
  phase: string;
  locale: string;
  message: string;
  startedAt: string;
  updatedAt: string;
  selectedDomains?: CatalogFetchDomainId[];
  discoveredTotal?: number;
  discoveryComplete?: boolean;
  completedCount?: number;
  fetchFailureCount?: number;
  parseFailureCount?: number;
  pendingCount?: number;
}

export interface CatalogFetchManifestSummary {
  domain: string;
  locale: string;
  artifactCount: number;
  rowCount: number;
}

export interface CatalogFetchPageCoverageGap {
  group: string;
  domain: string;
  locale: string;
  pageKey: string;
  relativePath: string;
}

export interface CatalogFetchManifestError {
  domain: string;
  locale: string;
  sourceUrl: string;
  message: string;
  hard: boolean;
  at: string;
  errorKind?: "fetch" | "parse";
}

export interface CatalogFetchManifest {
  fetchedAt: string;
  startedAt: string;
  mode: string;
  state: string;
  locales: string[];
  selectedDomains?: CatalogFetchDomainId[];
  discoveredTotal?: number;
  discoveryComplete?: boolean;
  completedCount?: number;
  fetchFailureCount?: number;
  parseFailureCount?: number;
  summaries: CatalogFetchManifestSummary[];
  errors: CatalogFetchManifestError[];
  errorCount: number;
  hardFailureCount: number;
  pageCoverageGaps?: CatalogFetchPageCoverageGap[];
  pageCoverageExtras?: CatalogFetchPageCoverageGap[];
}

export interface CatalogFetchRun {
  startedAt: string;
  updatedAt: string;
  mode: string;
  selectedDomains: CatalogFetchDomainId[];
  locales: CatalogLocaleId[];
  discoveredTotal: number;
  completedCount: number;
  fetchFailureCount: number;
  parseFailureCount: number;
  lastState: string;
}

export type CatalogFetchEventKind = "completed" | "fetch_failed" | "parse_failed";

export interface CatalogFetchEvent {
  kind: CatalogFetchEventKind;
  domain: string;
  locale: string;
  sourceUrl?: string;
  relativePath?: string;
  discoveredFrom?: string;
  message?: string;
  at: string;
}

export interface CatalogFetchEventsFile {
  events: CatalogFetchEvent[];
}

export interface CatalogFetchStagingDomainSummary {
  domain: string;
  artifactCount: number;
  summaryLabel: string;
  localeCount: number;
  stats: CatalogDomainStat[];
  summaries?: CatalogFetchManifestSummary[];
  samplePaths: string[];
}

export interface CatalogDomainStat {
  label: string;
  value: number;
}

export interface StartCatalogProcessRequest {
  smoke: boolean;
  domains?: CatalogFetchDomainId[];
  locales?: CatalogLocaleId[];
}

export interface CatalogProcessStatus {
  state: string;
  mode: string;
  phase: string;
  message: string;
  startedAt: string;
  updatedAt: string;
  selectedDomains?: CatalogFetchDomainId[];
  selectedLocales?: CatalogLocaleId[];
  localeCount?: number;
  errorCount?: number;
  warningCount?: number;
}

export interface CatalogValidationIssue {
  level: string;
  domain: string;
  code: string;
  message: string;
  recordId?: string;
  recordPath?: string;
  sourceUrl?: string;
  sourcePage?: string;
}

export interface CatalogValidationTotals {
  errorCount: number;
  warningCount: number;
  infoCount?: number;
}

export interface CatalogValidationSummary {
  schemaVersion: number;
  generatedAt: string;
  state: string;
  sourceStagingDir?: string;
  normalizedDir?: string;
  domains?: Record<string, unknown>;
  totals: CatalogValidationTotals;
  errors?: CatalogValidationIssue[];
  warnings?: CatalogValidationIssue[];
}

export interface CatalogNormalizedDomainSummary {
  domain: string;
  recordCount: number;
  summaryLabel: string;
  localeCount: number;
  stats: CatalogDomainStat[];
  samplePaths: string[];
}


export interface PatchNormalizedLocalizedRequest {
  domain: CatalogFetchDomainId;
  recordId: string;
  field: "displayName" | "modText";
  locale: CatalogLocaleId;
  value: string;
  tierRowKey?: string;
  locales?: CatalogLocaleId[];
}

export interface PatchNormalizedLocalizedResult {
  ok: boolean;
  error?: string;
  patch?: {
    relativePath: string;
    patchedCount: number;
  };
  validationSummary?: CatalogValidationSummary;
}

export interface StartCatalogDiffRequest {
  smoke: boolean;
  domains?: CatalogFetchDomainId[];
  locales?: CatalogLocaleId[];
}

export interface CatalogDiffStatus {
  state: string;
  mode: string;
  phase: string;
  message: string;
  startedAt: string;
  updatedAt: string;
  selectedDomains?: CatalogFetchDomainId[];
  selectedLocales?: CatalogLocaleId[];
  localeCount?: number;
  importGate?: string;
  errorCount?: number;
  warningCount?: number;
  infoCount?: number;
}

export interface CatalogDiffChange {
  domain: string;
  kind: string;
  severity: string;
  code: string;
  recordId?: string;
  message: string;
  details?: {
    missingLocales?: string[];
    [key: string]: unknown;
  };
}

export interface CatalogDiffDomainSummary {
  added: number;
  removed: number;
  changed: number;
  possibleRename: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
}

export interface CatalogDiffDomainReport {
  changes: CatalogDiffChange[];
  summary: CatalogDiffDomainSummary;
  notes?: string[];
}

export interface CatalogDiffReport {
  schemaVersion: number;
  generatedAt: string;
  importGate: string;
  validationState: string;
  baselineSource: string;
  runtimeDbPath?: string;
  candidateDbPath?: string;
  selectedDomains: string[];
  selectedLocales: string[];
  localeCount?: number;
  totals: CatalogValidationTotals;
  blockingIssues?: CatalogDiffChange[];
  changes?: CatalogDiffChange[];
  domains?: Record<string, CatalogDiffDomainReport>;
  summaryMarkdown?: string;
}

export interface StartCatalogImportRequest {
  smoke: boolean;
  confirmWarnings?: boolean;
  force?: boolean;
  publish?: boolean;
  domains?: CatalogFetchDomainId[];
  locales?: CatalogLocaleId[];
}

export interface CatalogImportStatus {
  state: string;
  mode: string;
  phase: string;
  message: string;
  startedAt: string;
  updatedAt: string;
  selectedDomains?: CatalogFetchDomainId[];
  selectedLocales?: CatalogLocaleId[];
  localeCount?: number;
  importGate?: string;
  warningCount?: number;
  errorCount?: number;
  confirmWarnings?: boolean;
  forceImport?: boolean;
  publish?: boolean;
}

export interface CatalogImportDomainReimport {
  domain: string;
  resources: string[];
  rowCounts: number[];
}

export interface CatalogImportReport {
  schemaVersion: number;
  generatedAt: string;
  mode: string;
  smoke?: boolean;
  confirmWarnings?: boolean;
  forceImport?: boolean;
  dbOnly?: boolean;
  legacyJsonUpdated?: boolean;
  stagingJsonDir?: string | null;
  importGate: string;
  validationState: string;
  selectedDomains: string[];
  selectedLocales: string[];
  localeCount?: number;
  warningCount?: number;
  jsonWritten?: boolean;
  dbReimportPending?: boolean;
  catalogDbPath?: string;
  publishRuntimePath?: string;
  publishCandidatePath?: string;
  publishBackupPath?: string;
  dbReimport?: {
    domains: CatalogImportDomainReimport[];
  };
  domains?: Record<string, unknown>;
}

export interface ModifierFamilyEntry {
  modFamily: string;
  label: string;
  generationType: string;
}

export interface GearSlotOption {
  slot: string;
  label: string;
  group: string;
  category: string;
  /** Stable English category key (e.g. `Bows`, `Body_Armours`). */
  categorySlug: string;
}

export interface GearAffixOption {
  label: string;
  modFamily: string;
  generationType: string;
  /**
   * Stable English `source_type` (`normal` / `essence` / `perfect_essence`).
   * BD Manager filters the affix picker by `(sourceType, generationType)`
   * sub-tabs; `desecrated` is excluded from this set on the Rust side.
   */
  sourceType: ModifierSourceType;
  /**
   * Templatized `mod_text` — the "詞綴" identity emitted by
   * `affix_options_by_category`. One option per
   * `(base_category_slug, generationType, template)` after source-priority
   * dedup (I032-04 follow-up 7); same template across different rolled
   * tiers collapses into a single picker entry. Mirrors
   * `BuildGearAffix.template` when the affix is saved.
   */
  template: string;
  /**
   * **Display-only** attribute provenance (I032-04 follow-up 7). Lists the
   * attribute codes (`str` / `dex` / `int` / `str_dex` / `str_int` /
   * `dex_int` / `str_dex_int`) of the attribute-suffixed category variants
   * this template appears on. Empty means the template is **universal** —
   * the picker omits the attribute tag for those entries. Order follows the
   * canonical str < dex < int < pairs < tri-hybrid sort so the label reads
   * `[基礎 後綴] [力, 力敏, 力智] +# 力量`. Never persisted to
   * `BuildGearAffix`; purely a UI disambiguator when several variants of
   * the same template need to be distinguishable inside one picker bucket.
   */
  attributeCodes: string[];
}

export interface GearBaseEntry {
  /** Catalog `item_slug`, e.g. `Bows|Crude_Bow`. */
  itemSlug: string;
  /** Localized display name for the current catalog locale, e.g. `粗製弓`. */
  name: string;
  /** Requirement level (0 if not provided). */
  requirementLevel: number;
}

export interface GearCategoryCatalog {
  category: string;
  group: string;
  /** Stable English category key (e.g. `Bows`, `Body_Armours`). */
  categorySlug: string;
  /** Items in this category. Display names come from `name`; persist with `itemSlug`. */
  bases: GearBaseEntry[];
  affixOptions: GearAffixOption[];
}

export interface GearCatalogSummary {
  slotOptions: GearSlotOption[];
  categories: GearCategoryCatalog[];
}

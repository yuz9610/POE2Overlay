import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  getCatalogDiffReport,
  getCatalogDiffStatus,
  getCatalogFetchManifest,
  getCatalogFetchStatus,
  getCatalogImportReport,
  getCatalogImportStatus,
  getCatalogProcessStatus,
  getCatalogValidationSummary,
  listPoe2dbNormalizedDomains,
  listPoe2dbStagingDomains,
  startCatalogDiff,
  startCatalogFetch,
  stopCatalogFetch,
  clearPoe2dbStaging,
  clearPoe2dbNormalized,
  clearPoe2dbDiff,
  clearPoe2dbImport,
  patchNormalizedLocalized,
  getCatalogFetchRun,
  getCatalogFetchEvents,
  startCatalogImport,
  startCatalogProcess,
} from "../../src/api/tauri";
import { PipelineDetailTableView } from "./PipelineDetailTableView";
import { PipelineStatLink } from "./PipelineStatLink";
import type { PipelineDetailItem, PipelineDetailView } from "./pipelineDetailTypes";
import {
  fetchManifestProgress,
  fetchRunProgress,
  fetchStatusProgress,
  type FetchProgressBreakdown,
} from "./fetchProgress";
import {
  collectDiffChangesBySeverity,
  diffDetailItems,
  fetchEventDetailItems,
  manifestErrorDetailItems,
  validationDetailItems,
} from "./pipelineIssueHelpers";
import {
  buildLocaleCoverageMatrix,
  localeCoverageGapCount,
  localeCoverageGapItems,
  manifestPageCoverageGapCount,
  pageCoverageExtraItems,
  pageCoverageGapItems,
} from "./fetchLocaleCoverage";
import { appLog } from "../../src/shared/appLog";
import type {
  CatalogDiffReport,
  CatalogDiffStatus,
  CatalogFetchDomainId,
  CatalogFetchEvent,
  CatalogFetchManifest,
  CatalogFetchRun,
  CatalogFetchStagingDomainSummary,
  CatalogFetchStatus,
  CatalogImportReport,
  CatalogImportStatus,
  CatalogLocaleId,
  CatalogNormalizedDomainSummary,
  CatalogProcessStatus,
  CatalogValidationSummary,
} from "../../src/types";

type PipelineLoadState =
  | { kind: "loading" }
  | {
      kind: "ready";
      status: CatalogFetchStatus;
      processStatus: CatalogProcessStatus;
      manifest: CatalogFetchManifest | null;
      validationSummary: CatalogValidationSummary | null;
      diffStatus: CatalogDiffStatus;
      diffReport: CatalogDiffReport | null;
      importStatus: CatalogImportStatus;
      importReport: CatalogImportReport | null;
      domains: CatalogFetchStagingDomainSummary[];
      normalizedDomains: CatalogNormalizedDomainSummary[];
      fetchRun: CatalogFetchRun | null;
      fetchEvents: CatalogFetchEvent[];
    }
  | { kind: "error"; message: string };

type PipelineTab = "fetch" | "clean" | "diff" | "import";

const IDLE_PROCESS_STATUS: CatalogProcessStatus = {
  state: "idle",
  mode: "",
  phase: "",
  message: "",
  startedAt: "",
  updatedAt: "",
};

const IDLE_IMPORT_STATUS: CatalogImportStatus = {
  state: "idle",
  mode: "",
  phase: "",
  message: "",
  startedAt: "",
  updatedAt: "",
};

const IDLE_DIFF_STATUS: CatalogDiffStatus = {
  state: "idle",
  mode: "",
  phase: "",
  message: "",
  startedAt: "",
  updatedAt: "",
};

const FETCH_DOMAIN_OPTIONS: { id: CatalogFetchDomainId; label: string }[] = [
  { id: "areas", label: "區域" },
  { id: "skills", label: "技能" },
  { id: "item-bases", label: "物品基底" },
  { id: "modifiers", label: "詞綴" },
];

const LOCALE_OPTIONS: { id: CatalogLocaleId; label: string }[] = [
  { id: "zh-TW", label: "繁體中文" },
  { id: "zh-CN", label: "简体中文" },
  { id: "en", label: "English" },
];

const DOMAIN_LABELS: Record<string, string> = Object.fromEntries(
  FETCH_DOMAIN_OPTIONS.map((option) => [option.id, option.label]),
);

const LOCALE_LABELS: Record<string, string> = Object.fromEntries(
  LOCALE_OPTIONS.map((option) => [option.id, option.label]),
);

const ALL_DOMAIN_IDS = FETCH_DOMAIN_OPTIONS.map((option) => option.id);
const ALL_LOCALE_IDS = LOCALE_OPTIONS.map((option) => option.id);

const PHASE_LABELS: Record<string, string> = {
  init: "初始化",
  discover: "發現總量",
  areas: "區域",
  skills: "技能",
  "item-bases": "物品基底",
  modifiers: "詞綴",
  "clean-areas": "清洗區域",
  "clean-skills": "清洗技能",
  "clean-item-bases": "清洗物品基底",
  "clean-modifiers": "清洗詞綴",
  validate: "校驗",
  "export-baseline": "匯出 baseline",
  load: "載入資料",
  report: "產生報告",
  "import-skills": "寫入技能 JSON",
  "import-item-bases": "寫入物品基底 JSON",
  "import-modifiers": "寫入詞綴 JSON",
  "import-areas": "比對區域",
  "json-done": "JSON 已更新",
  "awaiting-db-reimport": "等待寫入 catalog.db",
  "db-reimport": "匯入 catalog.db",
  done: "完成",
  error: "錯誤",
};

const DOMAIN_ENTRY_POINTS: {
  id: CatalogFetchDomainId;
  label: string;
  entry: string;
  smoke: string;
}[] = [
  {
    id: "areas",
    label: "區域",
    entry: "Act → 7 個 section（Act_1…4 + 3 interlude）→ 各 section Area 表 → map 頁",
    smoke: "section-index + Act_1 表 + The_Riverbank 頁 × 所選語系",
  },
  {
    id: "skills",
    label: "技能",
    entry:
      "Skill_Gems / Support_Gems / Spirit_Gems / Lineage_Supports 索引 → 宝石页",
    smoke: "Boneshatter 單頁 × 所選語系（煙測不抓索引 artifact）",
  },
  {
    id: "item-bases",
    label: "物品基底",
    entry: "內建 26 類 slug（Claws、Bows…）→ https://poe2db.tw/{locale}/{slug}",
    smoke: "Claws × 所選語系",
  },
  {
    id: "modifiers",
    label: "詞綴",
    entry: "https://poe2db.tw/{locale}/Modifiers → 各類 #ModifiersCalc",
    smoke: "Modifiers 索引 → Claws#ModifiersCalc × 所選語系",
  },
];

function phaseLabel(phase: string): string {
  return PHASE_LABELS[phase] ?? phase;
}

function statusLabel(status: CatalogFetchStatus): string {
  const parts = [status.state, phaseLabel(status.phase)].filter(Boolean);
  if (status.locale) {
    parts.push(status.locale);
  }
  return parts.join(" · ");
}

function formatDomains(domains: CatalogFetchDomainId[] | undefined): string {
  if (!domains || domains.length === 0) {
    return "—";
  }
  return domains.map((domain) => DOMAIN_LABELS[domain] ?? domain).join("、");
}

function formatLocales(locales: CatalogLocaleId[] | undefined): string {
  if (!locales || locales.length === 0) {
    return "—";
  }
  return locales.map((locale) => LOCALE_LABELS[locale] ?? locale).join("、");
}

function FetchProgressDisplay({
  progress,
  discovering,
  discoverMessage,
  newWriteCount,
  onOpenCompletedEvents,
  onOpenFetchFailures,
  onOpenParseFailures,
}: {
  progress: FetchProgressBreakdown;
  discovering: boolean;
  discoverMessage?: string;
  newWriteCount: number;
  onOpenCompletedEvents: () => void;
  onOpenFetchFailures: () => void;
  onOpenParseFailures: () => void;
}) {
  if (discovering) {
    return (
      <p className="catalog-dev-muted catalog-dev-pipeline-discovering">
        {discoverMessage || "正在發現待抓取連結…"}
      </p>
    );
  }

  if (progress.total <= 0) {
    return null;
  }

  return (
    <>
      <div
        className="catalog-dev-pipeline-progress-bar catalog-dev-pipeline-progress-bar-segmented"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.completed}
        aria-label={`已完成 ${progress.completed}，失敗 ${progress.failed}，待處理 ${progress.pending}`}
      >
        <div
          className="catalog-dev-pipeline-progress-segment catalog-dev-pipeline-progress-segment-completed"
          style={{ width: `${progress.completedPercent}%` }}
        />
        <div
          className="catalog-dev-pipeline-progress-segment catalog-dev-pipeline-progress-segment-failed"
          style={{ width: `${progress.failedPercent}%` }}
        />
        <div
          className="catalog-dev-pipeline-progress-segment catalog-dev-pipeline-progress-segment-pending"
          style={{ width: `${progress.pendingPercent}%` }}
        />
      </div>
      <dl className="catalog-dev-pipeline-dl">
        <div>
          <dt>總數</dt>
          <dd>{progress.total}</dd>
        </div>
        <div>
          <dt>已完成</dt>
          <dd>{progress.completed}</dd>
        </div>
        <div>
          <dt>待處理</dt>
          <dd>{progress.pending}</dd>
        </div>
        <PipelineStatLink
          label="抓取失敗"
          count={progress.fetchFailures}
          onOpen={onOpenFetchFailures}
        />
        <PipelineStatLink
          label="解析失敗"
          count={progress.parseFailures}
          onOpen={onOpenParseFailures}
        />
        <PipelineStatLink
          label="本次寫入"
          count={newWriteCount}
          onOpen={onOpenCompletedEvents}
        />
      </dl>
    </>
  );
}

function DomainLocalePicker({
  selectedDomains,
  selectedLocales,
  disabled,
  onToggleDomain,
  onToggleLocale,
}: {
  selectedDomains: CatalogFetchDomainId[];
  selectedLocales: CatalogLocaleId[];
  disabled: boolean;
  onToggleDomain: (domain: CatalogFetchDomainId) => void;
  onToggleLocale: (locale: CatalogLocaleId) => void;
}) {
  return (
    <>
      <div className="catalog-dev-pipeline-domain-picker">
        <p className="catalog-dev-muted">資料範圍（至少保留一項）：</p>
        <div className="catalog-dev-pipeline-domain-options">
          {FETCH_DOMAIN_OPTIONS.map((option) => (
            <label key={option.id} className="catalog-dev-pipeline-domain-option">
              <input
                type="checkbox"
                checked={selectedDomains.includes(option.id)}
                disabled={disabled}
                onChange={() => onToggleDomain(option.id)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>
      <div className="catalog-dev-pipeline-domain-picker">
        <p className="catalog-dev-muted">
          語系（目前 {LOCALE_OPTIONS.length} 種，之後可擴充；至少保留一項）：
        </p>
        <div className="catalog-dev-pipeline-domain-options">
          {LOCALE_OPTIONS.map((option) => (
            <label key={option.id} className="catalog-dev-pipeline-domain-option">
              <input
                type="checkbox"
                checked={selectedLocales.includes(option.id)}
                disabled={disabled}
                onChange={() => onToggleLocale(option.id)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>
    </>
  );
}

function InventoryList({
  title,
  emptyMessage,
  items,
}: {
  title: string;
  emptyMessage: string;
  items: { domain: string; summaryLabel: string; samplePaths: string[] }[];
}) {
  return (
    <section className="catalog-dev-pipeline-section">
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="catalog-dev-muted">{emptyMessage}</p>
      ) : (
        <ul className="catalog-dev-pipeline-domains">
          {items.map((item) => (
            <li key={item.domain}>
              <strong>{DOMAIN_LABELS[item.domain] ?? item.domain}</strong>
              {item.summaryLabel ? (
                <>
                  {" "}
                  · <span className="catalog-dev-pipeline-summary">{item.summaryLabel}</span>
                </>
              ) : null}
              {item.samplePaths.length > 0 ? (
                <ul>
                  {item.samplePaths.map((samplePath) => (
                    <li key={samplePath}>
                      <code>{samplePath}</code>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}



export function PipelinePanel() {
  const [state, setState] = useState<PipelineLoadState>({ kind: "loading" });
  const [activeTab, setActiveTab] = useState<PipelineTab>("fetch");
  const [fetchBusy, setFetchBusy] = useState(false);
  const [processBusy, setProcessBusy] = useState(false);
  const [diffBusy, setDiffBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [forceImport, setForceImport] = useState(false);
  const [patchBusyId, setPatchBusyId] = useState<string | null>(null);
  const [detailView, setDetailView] = useState<PipelineDetailView | null>(null);
  const [selectedDomains, setSelectedDomains] =
    useState<CatalogFetchDomainId[]>(ALL_DOMAIN_IDS);
  const [selectedLocales, setSelectedLocales] =
    useState<CatalogLocaleId[]>(ALL_LOCALE_IDS);

  const refresh = useCallback(async () => {
    appLog.debug("catalog-dev-ui-pipeline", "refresh.begin");
    try {
      const [
        status,
        processStatus,
        manifest,
        validationSummary,
        diffStatus,
        diffReport,
        importStatus,
        importReport,
        domains,
        normalizedDomains,
        fetchRun,
        fetchEventsPayload,
      ] = await Promise.all([
          getCatalogFetchStatus(),
          getCatalogProcessStatus(),
          getCatalogFetchManifest(),
          getCatalogValidationSummary(),
          getCatalogDiffStatus(),
          getCatalogDiffReport(),
          getCatalogImportStatus(),
          getCatalogImportReport(),
          listPoe2dbStagingDomains(),
          listPoe2dbNormalizedDomains(),
          getCatalogFetchRun(),
          getCatalogFetchEvents(),
        ]);
      setState({
        kind: "ready",
        status,
        processStatus,
        manifest,
        validationSummary,
        diffStatus,
        diffReport,
        importStatus,
        importReport,
        domains,
        normalizedDomains,
        fetchRun,
        fetchEvents: fetchEventsPayload.events ?? [],
      });
      appLog.debug("catalog-dev-ui-pipeline", "refresh.ready", {
        fetchState: status.state,
        processState: processStatus.state,
        artifactDomains: domains.length,
        normalizedDomains: normalizedDomains.length,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: "error", message });
      appLog.warn("catalog-dev-ui-pipeline", "refresh.failed", { message });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let disposed = false;
    const unlistenPromise = listen<CatalogFetchStatus>(
      "catalog-fetch-status-changed",
      (event) => {
        if (disposed) {
          return;
        }
        appLog.info("catalog-dev-ui-pipeline", "status.changed", {
          state: event.payload.state,
          phase: event.payload.phase,
        });
        if (event.payload.state === "running") {
          void getCatalogFetchEvents()
            .then((payload) => {
              if (disposed) {
                return;
              }
              setState((current) =>
                current.kind === "ready"
                  ? {
                      ...current,
                      status: event.payload,
                      fetchEvents: payload.events ?? [],
                    }
                  : current,
              );
            })
            .catch(() => {
              if (disposed) {
                return;
              }
              setState((current) =>
                current.kind === "ready"
                  ? { ...current, status: event.payload }
                  : current,
              );
            });
          return;
        }
        setState((current) =>
          current.kind === "ready" ? { ...current, status: event.payload } : current,
        );
        setFetchBusy(false);
        void refresh();
      },
    );

    const unlistenProcessPromise = listen<CatalogProcessStatus>(
      "catalog-process-status-changed",
      (event) => {
        if (disposed) {
          return;
        }
        appLog.info("catalog-dev-ui-pipeline", "process.status.changed", {
          state: event.payload.state,
          phase: event.payload.phase,
        });
        setState((current) =>
          current.kind === "ready"
            ? { ...current, processStatus: event.payload }
            : current,
        );
        if (event.payload.state !== "running") {
          setProcessBusy(false);
          void refresh();
        }
      },
    );

    const unlistenDiffPromise = listen<CatalogDiffStatus>(
      "catalog-diff-status-changed",
      (event) => {
        if (disposed) {
          return;
        }
        appLog.info("catalog-dev-ui-pipeline", "diff.status.changed", {
          state: event.payload.state,
          phase: event.payload.phase,
          importGate: event.payload.importGate,
        });
        setState((current) =>
          current.kind === "ready"
            ? { ...current, diffStatus: event.payload }
            : current,
        );
        if (event.payload.state !== "running") {
          setDiffBusy(false);
          void refresh();
        }
      },
    );

    const unlistenImportPromise = listen<CatalogImportStatus>(
      "catalog-import-status-changed",
      (event) => {
        if (disposed) {
          return;
        }
        appLog.info("catalog-dev-ui-pipeline", "import.status.changed", {
          state: event.payload.state,
          phase: event.payload.phase,
        });
        setState((current) =>
          current.kind === "ready"
            ? { ...current, importStatus: event.payload }
            : current,
        );
        if (event.payload.state !== "running") {
          setImportBusy(false);
          void refresh();
        }
      },
    );

    return () => {
      disposed = true;
      void unlistenPromise.then((unlisten) => unlisten());
      void unlistenProcessPromise.then((unlisten) => unlisten());
      void unlistenDiffPromise.then((unlisten) => unlisten());
      void unlistenImportPromise.then((unlisten) => unlisten());
    };
  }, [refresh]);

  const toggleDomain = (domain: CatalogFetchDomainId) => {
    setSelectedDomains((current) => {
      if (current.includes(domain)) {
        const next = current.filter((item) => item !== domain);
        return next.length === 0 ? current : next;
      }
      return [...current, domain];
    });
  };

  const toggleLocale = (locale: CatalogLocaleId) => {
    setSelectedLocales((current) => {
      if (current.includes(locale)) {
        const next = current.filter((item) => item !== locale);
        return next.length === 0 ? current : next;
      }
      return [...current, locale];
    });
  };

  const runFetch = async (
    smoke: boolean,
    retryFailed = false,
    domainOverride?: CatalogFetchDomainId[],
    localeOverride?: CatalogLocaleId[],
  ) => {
    const domains = domainOverride ?? selectedDomains;
    const locales = localeOverride ?? selectedLocales;
    setFetchBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "fetch.start", {
      smoke,
      retryFailed,
      domains: smoke ? undefined : domains,
      locales,
    });
    try {
      const status = await startCatalogFetch({
        smoke,
        retryFailed,
        domains: smoke ? undefined : domains,
        locales,
      });
      setState((current) =>
        current.kind === "ready"
          ? { ...current, status }
          : {
              kind: "ready",
              status,
              processStatus: IDLE_PROCESS_STATUS,
              diffStatus: IDLE_DIFF_STATUS,
              importStatus: IDLE_IMPORT_STATUS,
              manifest: null,
              validationSummary: null,
              diffReport: null,
              importReport: null,
              domains: [],
              normalizedDomains: [],
              fetchRun: null,
              fetchEvents: [],
            },
      );
    } catch (error) {
      setFetchBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "fetch.failed", { message });
      setState({ kind: "error", message });
    }
  };

  const stopFetch = async () => {
    setFetchBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "fetch.stop");
    try {
      const status = await stopCatalogFetch();
      setState((current) =>
        current.kind === "ready"
          ? { ...current, status }
          : {
              kind: "ready",
              status,
              processStatus: IDLE_PROCESS_STATUS,
              diffStatus: IDLE_DIFF_STATUS,
              importStatus: IDLE_IMPORT_STATUS,
              manifest: null,
              validationSummary: null,
              diffReport: null,
              importReport: null,
              domains: [],
              normalizedDomains: [],
              fetchRun: null,
              fetchEvents: [],
            },
      );
    } catch (error) {
      setFetchBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "fetch.stop.failed", { message });
      setState({ kind: "error", message });
    }
  };

  const clearStaging = async () => {
    if (
      !window.confirm(
        "確定要清空 data/poe2db-staging/ 內所有已抓取資料嗎？此操作無法復原。",
      )
    ) {
      return;
    }
    appLog.info("catalog-dev-ui-pipeline", "staging.clear");
    try {
      await clearPoe2dbStaging();
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "staging.clear.failed", { message });
      setState({ kind: "error", message });
    }
  };



  const openDetail = (view: PipelineDetailView) => {
    setDetailView(view);
  };

  const openFetchEventDetail = async (
    title: string,
    kind: CatalogFetchEvent["kind"],
    emptyMessage: string,
  ) => {
    const payload = await getCatalogFetchEvents();
    setState((current) =>
      current.kind === "ready"
        ? { ...current, fetchEvents: payload.events ?? [] }
        : current,
    );
    openDetail({
      title,
      items: fetchEventDetailItems(payload.events ?? [], kind),
      emptyMessage,
    });
  };

  const saveLocaleFix = async (item: PipelineDetailItem, value: string) => {
    if (!item.editable) {
      return;
    }
    setPatchBusyId(item.id);
    try {
      const result = await patchNormalizedLocalized({
        domain: item.editable.domain,
        recordId: item.editable.recordId,
        field: item.editable.field,
        locale: item.editable.locale,
        value,
        tierRowKey: item.editable.tierRowKey,
        locales: selectedLocales,
      });
      if (!result.ok) {
        throw new Error(result.error || "patch failed");
      }
      await refresh();
      setDetailView(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: "error", message });
    } finally {
      setPatchBusyId(null);
    }
  };

  const clearNormalized = async () => {
    if (
      !window.confirm(
        "確定要清空 data/poe2db-normalized/ 內所有清洗輸出嗎？不會修改 catalog.db。",
      )
    ) {
      return;
    }
    try {
      await clearPoe2dbNormalized();
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: "error", message });
    }
  };

  const clearDiff = async () => {
    if (!window.confirm("確定要清空 data/poe2db-diff/ 內所有對比報告嗎？")) {
      return;
    }
    try {
      await clearPoe2dbDiff();
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: "error", message });
    }
  };

  const clearImport = async () => {
    if (
      !window.confirm(
        "確定要清空 data/poe2db-import/ 內容嗎？只會清除 import 報告，不會修改 catalog.db。",
      )
    ) {
      return;
    }
    try {
      await clearPoe2dbImport();
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: "error", message });
    }
  };

  const runProcess = async (smoke: boolean) => {
    setProcessBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "process.start", {
      smoke,
      domains: selectedDomains,
      locales: selectedLocales,
    });
    try {
      const processStatus = await startCatalogProcess({
        smoke,
        domains: selectedDomains,
        locales: selectedLocales,
      });
      setState((current) =>
        current.kind === "ready"
          ? { ...current, processStatus }
          : {
              kind: "ready",
              status: {
                state: "idle",
                mode: "",
                phase: "",
                locale: "",
                message: "",
                startedAt: "",
                updatedAt: "",
              },
              processStatus,
              diffStatus: IDLE_DIFF_STATUS,
              importStatus: IDLE_IMPORT_STATUS,
              manifest: null,
              validationSummary: null,
              diffReport: null,
              importReport: null,
              domains: [],
              normalizedDomains: [],
              fetchRun: null,
              fetchEvents: [],
            },
      );
    } catch (error) {
      setProcessBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "process.failed", { message });
      setState({ kind: "error", message });
    }
  };

  const runDiff = async (smoke: boolean) => {
    setDiffBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "diff.start", {
      smoke,
      domains: selectedDomains,
      locales: selectedLocales,
    });
    try {
      const diffStatus = await startCatalogDiff({
        smoke,
        domains: selectedDomains,
        locales: selectedLocales,
      });
      setState((current) =>
        current.kind === "ready"
          ? { ...current, diffStatus }
          : {
              kind: "ready",
              status: {
                state: "idle",
                mode: "",
                phase: "",
                locale: "",
                message: "",
                startedAt: "",
                updatedAt: "",
              },
              processStatus: IDLE_PROCESS_STATUS,
              diffStatus,
              manifest: null,
              validationSummary: null,
              diffReport: null,
              importReport: null,
              domains: [],
              normalizedDomains: [],
              fetchRun: null,
              fetchEvents: [],
            },
      );
    } catch (error) {
      setDiffBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "diff.failed", { message });
      setState({ kind: "error", message });
    }
  };

  const runImport = async (
    smoke: boolean,
    options: { confirmWarnings: boolean; force?: boolean },
  ) => {
    const { confirmWarnings, force = false } = options;
    setImportBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "import.start", {
      smoke,
      confirmWarnings,
      force,
      domains: selectedDomains,
      locales: selectedLocales,
    });
    try {
      const importStatus = await startCatalogImport({
        smoke,
        confirmWarnings: force || confirmWarnings,
        force,
        domains: selectedDomains,
        locales: selectedLocales,
      });
      setState((current) =>
        current.kind === "ready"
          ? { ...current, importStatus }
          : {
              kind: "ready",
              status: {
                state: "idle",
                mode: "",
                phase: "",
                locale: "",
                message: "",
                startedAt: "",
                updatedAt: "",
              },
              processStatus: IDLE_PROCESS_STATUS,
              diffStatus: IDLE_DIFF_STATUS,
              importStatus,
              manifest: null,
              validationSummary: null,
              diffReport: null,
              importReport: null,
              domains: [],
              normalizedDomains: [],
              fetchRun: null,
              fetchEvents: [],
            },
      );
    } catch (error) {
      setImportBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "import.failed", { message });
      setState({ kind: "error", message });
    }
  };

  if (state.kind === "loading") {
    return <p className="catalog-dev-muted">正在載入資料管理狀態…</p>;
  }

  if (state.kind === "error") {
    return (
      <div className="catalog-dev-pipeline">
        <p className="catalog-dev-error">{state.message}</p>
        <button type="button" onClick={() => void refresh()}>
          重試
        </button>
      </div>
    );
  }

  const {
    status,
    processStatus,
    manifest,
    validationSummary,
    diffStatus,
    diffReport,
    importStatus,
    importReport,
    domains,
    normalizedDomains,
    fetchRun,
    fetchEvents,
  } = state;
  const isFetchRunning = status.state === "running" || fetchBusy;
  const isProcessRunning = processStatus.state === "running" || processBusy;
  const isDiffRunning = diffStatus.state === "running" || diffBusy;
  const isImportRunning = importStatus.state === "running" || importBusy;
  const pipelineBusy = isFetchRunning || isProcessRunning || isDiffRunning || isImportRunning;
  const diffWarningCount = diffReport?.totals.warningCount ?? diffStatus.warningCount ?? 0;
  const importNeedsWarningConfirm = diffWarningCount > 0;
  const failureCount = (fetchRun?.fetchFailureCount ?? status.fetchFailureCount ?? 0)
    + (fetchRun?.parseFailureCount ?? status.parseFailureCount ?? 0);
  const canRetryFailed =
    (status.state === "failed" || status.state === "cancelled") && !pipelineBusy && failureCount > 0;
  const retryDomains =
    fetchRun?.selectedDomains && fetchRun.selectedDomains.length > 0
      ? fetchRun.selectedDomains
      : status.selectedDomains && status.selectedDomains.length > 0
        ? status.selectedDomains
        : selectedDomains;
  const progress = fetchStatusProgress(status);
  const coverageLocales = manifest?.locales?.length ? manifest.locales : selectedLocales;
  const localeCoverageRows = buildLocaleCoverageMatrix(manifest?.summaries, coverageLocales);
  const pageGaps = manifest?.pageCoverageGaps ?? [];
  const pageExtras = manifest?.pageCoverageExtras ?? [];
  const pageGapCount = manifestPageCoverageGapCount(pageGaps, pageExtras);
  const localeCoverageGaps = pageGapCount > 0 ? pageGapCount : localeCoverageGapCount(localeCoverageRows);
  const discovering = isFetchRunning && status.phase === "discover" && !status.discoveryComplete;

  const pickerDisabled = pipelineBusy;
  const selectionValid = selectedDomains.length > 0 && selectedLocales.length > 0;

  if (detailView) {
    return (
      <div className="catalog-dev-pipeline">
        <PipelineDetailTableView
          view={detailView}
          onBack={() => setDetailView(null)}
          onSaveLocale={detailView.allowLocaleEdit ? saveLocaleFix : undefined}
          saveBusyId={patchBusyId}
        />
      </div>
    );
  }

  return (
    <div className="catalog-dev-pipeline">
      <div className="catalog-dev-pipeline-tabs" role="tablist" aria-label="資料管理步驟">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "fetch"}
          className={activeTab === "fetch" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("fetch");
          }}
        >
          抓取
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "clean"}
          className={activeTab === "clean" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("clean");
          }}
        >
          清洗
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "diff"}
          className={activeTab === "diff" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("diff");
          }}
        >
          對比
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "import"}
          className={activeTab === "import" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("import");
          }}
        >
          導入
        </button>
      </div>

      <DomainLocalePicker
        selectedDomains={selectedDomains}
        selectedLocales={selectedLocales}
        disabled={pickerDisabled}
        onToggleDomain={toggleDomain}
        onToggleLocale={toggleLocale}
      />

      {activeTab === "fetch" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>Poe2DB 抓取</h2>
            <p className="catalog-dev-muted">
              在背景執行 <code>scripts/fetch_poe2db_catalog.ps1</code>，輸出至{" "}
              <code>data/poe2db-staging/</code>。可只抓取勾選的範圍與語系。
            </p>
            <details className="catalog-dev-pipeline-entry-points">
              <summary>各範圍起始點（poe2db.tw）</summary>
              <ul>
                {DOMAIN_ENTRY_POINTS.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.label}</strong> · {entry.entry}
                    <br />
                    <span className="catalog-dev-muted">煙測：{entry.smoke}</span>
                  </li>
                ))}
              </ul>
            </details>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runFetch(true)}
              >
                煙測抓取
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runFetch(false)}
              >
                完整抓取
              </button>
              {canRetryFailed ? (
                <button
                  type="button"
                  disabled={pipelineBusy}
                  onClick={() => void runFetch(status.mode !== "smoke", true, retryDomains)}
                >
                  重試失敗項目
                </button>
              ) : null}
              <button
                type="button"
                disabled={!isFetchRunning}
                onClick={() => void stopFetch()}
              >
                停止抓取
              </button>
              <button
                type="button"
                disabled={isFetchRunning}
                onClick={() => void clearStaging()}
              >
                清空 staging
              </button>
              <button type="button" disabled={pipelineBusy} onClick={() => void refresh()}>
                重新整理
              </button>
            </div>
          </section>

          <section className="catalog-dev-pipeline-section">
            <h3>抓取狀態</h3>
            {isFetchRunning || progress.total > 0 || status.discoveryComplete ? (
              <div className="catalog-dev-pipeline-progress">
                <FetchProgressDisplay
                  progress={progress}
                  discovering={discovering}
                  newWriteCount={
                    fetchEvents?.events?.filter((event) => event.kind === "completed").length ?? 0
                  }
                  discoverMessage={`正在發現待抓取連結… ${status.message || phaseLabel(status.phase)}${status.locale ? `（${status.locale}）` : ""}`}
                  onOpenCompletedEvents={() =>
                    void openFetchEventDetail(
                      "抓取 · 本次寫入",
                      "completed",
                      "尚無 completed 事件。",
                    )
                  }
                  onOpenFetchFailures={() =>
                    void openFetchEventDetail(
                      "抓取 · 抓取失敗",
                      "fetch_failed",
                      "尚無 fetch_failed 事件。",
                    )
                  }
                  onOpenParseFailures={() =>
                    void openFetchEventDetail(
                      "抓取 · 解析失敗",
                      "parse_failed",
                      "尚無 parse_failed 事件。",
                    )
                  }
                />
              </div>
            ) : null}
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>進度</dt>
                <dd>{statusLabel(status)}</dd>
              </div>
              <div>
                <dt>目前階段</dt>
                <dd>{phaseLabel(status.phase) || "—"}</dd>
              </div>
              <div>
                <dt>本次範圍</dt>
                <dd>{formatDomains(status.selectedDomains)}</dd>
              </div>
              <div>
                <dt>模式</dt>
                <dd>
                  {status.mode || "—"}
                </dd>
              </div>
              <div>
                <dt>訊息</dt>
                <dd>{status.message || "—"}</dd>
              </div>
              <div>
                <dt>更新時間</dt>
                <dd>{status.updatedAt || "—"}</dd>
              </div>
            </dl>
          </section>

          {fetchRun ? (
            <section className="catalog-dev-pipeline-section">
              <h3>抓取 run 累計</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>開始 / 更新</dt>
                  <dd>
                    {fetchRun.startedAt} → {fetchRun.updatedAt}
                  </dd>
                </div>
                <div>
                  <dt>已完成 / 總數 / 待處理</dt>
                  <dd>
                    {(() => {
                      const runProgress = fetchRunProgress(fetchRun);
                      return `${runProgress.completed} / ${runProgress.total} / ${runProgress.pending}`;
                    })()}
                  </dd>
                </div>
                <div>
                  <dt>抓取 / 解析失敗</dt>
                  <dd>
                    {fetchRun.fetchFailureCount} / {fetchRun.parseFailureCount}
                  </dd>
                </div>
                <div>
                  <dt>上次狀態</dt>
                  <dd>{fetchRun.lastState}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          {manifest ? (
            <section className="catalog-dev-pipeline-section">
              <h3>上次 manifest</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>結果</dt>
                  <dd>
                    {manifest.state} · {manifest.mode} · 硬失敗 {manifest.hardFailureCount}
                  </dd>
                </div>
                <div>
                  <dt>範圍</dt>
                  <dd>{formatDomains(manifest.selectedDomains)}</dd>
                </div>
                <div>
                  <dt>語系</dt>
                  <dd>
                    {manifest.locales?.length
                      ? `${manifest.locales.length} 種（${manifest.locales.join(", ")}）`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>已完成 / 總數 / 待處理</dt>
                  <dd>
                    {(() => {
                      const manifestProgress = fetchManifestProgress(manifest);
                      return `${manifestProgress.completed} / ${manifestProgress.total} / ${manifestProgress.pending}`;
                    })()}
                  </dd>
                </div>
                <div>
                  <dt>抓取 / 解析失敗</dt>
                  <dd>
                    {manifest.fetchFailureCount ?? 0} / {manifest.parseFailureCount ?? 0}
                  </dd>
                </div>
                <div>
                  <dt>錯誤數</dt>
                  <dd>
                    <PipelineStatLink
                      label="錯誤"
                      count={manifest.errorCount}
                      onOpen={() =>
                        openDetail({
                          title: "上次 manifest · 錯誤",
                          items: manifestErrorDetailItems(manifest.errors),
                          emptyMessage: "無錯誤紀錄。",
                        })
                      }
                    />
                  </dd>
                </div>
              </dl>
              {manifest.summaries?.length ? (
                <>
                  <h3>語系覆蓋（union 頁面 × 各語系）</h3>
                  {localeCoverageGaps > 0 ? (
                    <p className="catalog-dev-pipeline-alert">
                      有 {localeCoverageGaps} 個語系缺口。
                      <PipelineStatLink
                        label="查看缺口"
                        count={localeCoverageGaps}
                        onOpen={() =>
                          openDetail({
                            title: "抓取 · 語系頁面缺口",
                            items: [
                              ...pageCoverageGapItems(pageGaps),
                              ...pageCoverageExtraItems(pageExtras),
                              ...(pageGapCount > 0 ? [] : localeCoverageGapItems(localeCoverageRows)),
                            ],
                            emptyMessage: "各語系页面一致。",
                          })
                        }
                      />
                    </p>
                  ) : (
                    <p className="catalog-dev-muted">各 domain 語系列數一致。</p>
                  )}
                  <div className="catalog-dev-pipeline-table-wrap">
                    <table className="catalog-dev-pipeline-table catalog-dev-pipeline-coverage-table">
                      <thead>
                        <tr>
                          <th>Domain</th>
                          {coverageLocales.map((locale) => (
                            <th key={locale}>{locale}</th>
                          ))}
                          <th>預期</th>
                        </tr>
                      </thead>
                      <tbody>
                        {localeCoverageRows.map((row) => (
                          <tr
                            key={row.domain}
                            className={
                              row.gapLocales.length > 0
                                ? "catalog-dev-pipeline-coverage-gap"
                                : undefined
                            }
                          >
                            <td>
                              <code>{row.domain}</code>
                            </td>
                            {coverageLocales.map((locale) => (
                              <td
                                key={`${row.domain}-${locale}`}
                                className={
                                  row.counts[locale] < row.expected
                                    ? "catalog-dev-pipeline-coverage-low"
                                    : undefined
                                }
                              >
                                {row.counts[locale] ?? 0}
                              </td>
                            ))}
                            <td>{row.expected}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </section>
          ) : null}
        </>
      ) : null}

      {activeTab === "clean" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>清洗與校驗</h2>
            <p className="catalog-dev-muted">
              在背景執行 <code>scripts/process_poe2db_catalog.mjs</code>，讀取{" "}
              <code>data/poe2db-staging/</code>，輸出至 <code>data/poe2db-normalized/</code>
              。只會覆寫勾選範圍的 normalized 輸出；未勾選的 domain 保留原資料。
            </p>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runProcess(true)}
              >
                煙測清洗／校驗
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runProcess(false)}
              >
                完整清洗／校驗
              </button>
              <button
                type="button"
                disabled={isProcessRunning}
                onClick={() => void clearNormalized()}
              >
                清空 normalized
              </button>
              <button type="button" disabled={pipelineBusy} onClick={() => void refresh()}>
                重新整理
              </button>
            </div>
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>進度</dt>
                <dd>
                  {[processStatus.state, phaseLabel(processStatus.phase)]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt>本次範圍</dt>
                <dd>{formatDomains(processStatus.selectedDomains)}</dd>
              </div>
              <div>
                <dt>本次語系</dt>
                <dd>
                  {processStatus.localeCount
                    ? `${processStatus.localeCount} 種 · ${formatLocales(processStatus.selectedLocales)}`
                    : formatLocales(processStatus.selectedLocales)}
                </dd>
              </div>
              <div>
                <dt>模式</dt>
                <dd>{processStatus.mode || "—"}</dd>
              </div>
              <div>
                <dt>訊息</dt>
                <dd>{processStatus.message || "—"}</dd>
              </div>
              <PipelineStatLink
                label="錯誤"
                count={processStatus.errorCount ?? validationSummary?.totals.errorCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: "清洗 · 錯誤",
                    items: validationDetailItems(validationSummary?.errors),
                    emptyMessage: "無錯誤。",
                    allowLocaleEdit: true,
                  })
                }
              />
              <PipelineStatLink
                label="警告"
                count={processStatus.warningCount ?? validationSummary?.totals.warningCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: "清洗 · 警告",
                    items: validationDetailItems(validationSummary?.warnings),
                    emptyMessage: "無警告。",
                    allowLocaleEdit: true,
                  })
                }
              />
              <div>
                <dt>更新時間</dt>
                <dd>{processStatus.updatedAt || "—"}</dd>
              </div>
            </dl>
          </section>

          {validationSummary ? (
            <section className="catalog-dev-pipeline-section">
              <h3>Validation 摘要</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>結果</dt>
                  <dd>
                    {validationSummary.state} · 錯誤 {validationSummary.totals.errorCount} · 警告{" "}
                    {validationSummary.totals.warningCount}
                  </dd>
                </div>
                <div>
                  <dt>產生時間</dt>
                  <dd>{validationSummary.generatedAt || "—"}</dd>
                </div>
              </dl>
              <dl className="catalog-dev-pipeline-dl">
                <PipelineStatLink
                  label="錯誤明細"
                  count={validationSummary.totals.errorCount}
                  onOpen={() =>
                    openDetail({
                      title: "Validation · 錯誤",
                      items: validationDetailItems(validationSummary.errors),
                      emptyMessage: "無 blocking 錯誤。",
                      allowLocaleEdit: true,
                    })
                  }
                />
                <PipelineStatLink
                  label="警告明細"
                  count={validationSummary.totals.warningCount}
                  onOpen={() =>
                    openDetail({
                      title: "Validation · 警告",
                      items: validationDetailItems(validationSummary.warnings),
                      emptyMessage: "無警告。",
                      allowLocaleEdit: true,
                    })
                  }
                />
              </dl>
            </section>
          ) : null}
        </>
      ) : null}

      {activeTab === "diff" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>對比</h2>
            <p className="catalog-dev-muted">
              以目前 <code>data/catalog.db</code> 為 baseline，對比{" "}
              <code>data/poe2db-normalized/</code>，產出{" "}
              <code>data/poe2db-diff/diff-report.json</code> 供導入 gate 使用。
            </p>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runDiff(true)}
              >
                煙測對比
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runDiff(false)}
              >
                完整對比
              </button>
              <button
                type="button"
                disabled={isDiffRunning}
                onClick={() => void clearDiff()}
              >
                清空 diff
              </button>
              <button type="button" disabled={pipelineBusy} onClick={() => void refresh()}>
                重新整理
              </button>
            </div>
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>進度</dt>
                <dd>
                  {[diffStatus.state, phaseLabel(diffStatus.phase)].filter(Boolean).join(" · ") ||
                    "—"}
                </dd>
              </div>
              <div>
                <dt>Import gate</dt>
                <dd>{diffReport?.importGate || diffStatus.importGate || "—"}</dd>
              </div>
              <div>
                <dt>本次範圍</dt>
                <dd>{formatDomains(diffStatus.selectedDomains)}</dd>
              </div>
              <div>
                <dt>Baseline</dt>
                <dd>catalog.db</dd>
              </div>
              <PipelineStatLink
                label="錯誤"
                count={diffStatus.errorCount ?? diffReport?.totals.errorCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: "對比 · 錯誤",
                    diffChanges: collectDiffChangesBySeverity(diffReport, "error"),
                    items: [],
                    emptyMessage: "無 diff 錯誤。",
                    allowLocaleEdit: true,
                    hint: "含 pipeline 阻塞與資料 diff 錯誤。手動補 locale 後請重新執行對比。",
                  })
                }
              />
              <PipelineStatLink
                label="警告"
                count={diffStatus.warningCount ?? diffReport?.totals.warningCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: "對比 · 警告",
                    diffChanges: collectDiffChangesBySeverity(diffReport, "warning"),
                    items: [],
                    emptyMessage: "無 diff 警告。",
                    allowLocaleEdit: true,
                    hint: "「之前／之後」欄位顯示 catalog.db 與 normalized 候選的差異。",
                  })
                }
              />
              <PipelineStatLink
                label="Info"
                count={diffStatus.infoCount ?? diffReport?.totals.infoCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: "對比 · Info",
                    diffChanges: collectDiffChangesBySeverity(diffReport, "info"),
                    items: [],
                    emptyMessage: "無 diff info。",
                  })
                }
              />
              <div>
                <dt>訊息</dt>
                <dd>{diffStatus.message || "—"}</dd>
              </div>
            </dl>
          </section>

          {diffReport ? (
            <section className="catalog-dev-pipeline-section">
              <h3>對比摘要</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>結果</dt>
                  <dd>
                    {diffReport.importGate} · validation {diffReport.validationState} ·{" "}
                    {diffReport.generatedAt}
                  </dd>
                </div>
              </dl>
              {diffReport.domains ? (
                <ul className="catalog-dev-pipeline-domains">
                  {Object.entries(diffReport.domains).map(([domain, domainReport]) => (
                    <li key={domain}>
                      <strong>{DOMAIN_LABELS[domain] ?? domain}</strong> · 新增{" "}
                      {domainReport.summary.added}、移除 {domainReport.summary.removed}、變更{" "}
                      {domainReport.summary.changed}
                      {domainReport.summary.warningCount > 0
                        ? ` · 警告 ${domainReport.summary.warningCount}`
                        : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
              <dl className="catalog-dev-pipeline-dl">
                <PipelineStatLink
                  label="Blocking"
                  count={diffReport.blockingIssues?.length ?? 0}
                  onOpen={() =>
                    openDetail({
                      title: "對比 · Blocking",
                      items: diffDetailItems(diffReport.blockingIssues),
                      emptyMessage: "無 blocking issues。",
                      allowLocaleEdit: true,
                      hint: "手動補 locale 會寫入 data/poe2db-normalized/ 並重新校驗；請再執行「對比」刷新 diff 報告。",
                    })
                  }
                />
                <PipelineStatLink
                  label="全部變更"
                  count={diffReport.changes?.length ?? 0}
                  onOpen={() =>
                    openDetail({
                      title: "對比 · 全部變更",
                      items: diffDetailItems(diffReport.changes),
                      emptyMessage: "無 diff 變更紀錄。",
                      allowLocaleEdit: true,
                      hint: "手動補 locale 會寫入 data/poe2db-normalized/ 並重新校驗；請再執行「對比」刷新 diff 報告。",
                    })
                  }
                />
              </dl>
            </section>
          ) : null}
        </>
      ) : null}

      {activeTab === "import" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>導入</h2>
            <p className="catalog-dev-muted">
              匯入流程：normalized → staging JSON → <code>catalog.db</code>（不修改 <code>data/</code>{" "}
              既有 JSON）。一般匯入需 validation / diff gate 通過；勾選「強制導入」略過 gate，缺漏 locale 以 fallback 補齊。
            </p>
            <label className="catalog-dev-pipeline-checkbox">
              <input
                type="checkbox"
                checked={forceImport}
                disabled={pipelineBusy}
                onChange={(event) => setForceImport(event.target.checked)}
              />
              強制導入（略過 validation / diff gate；缺 locale 以 fallback 補齊）
            </label>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={
                  pipelineBusy ||
                  !selectionValid ||
                  (!forceImport && diffReport?.importGate !== "passed")
                }
                onClick={() =>
                  void runImport(true, {
                    confirmWarnings: importNeedsWarningConfirm,
                    force: forceImport,
                  })
                }
              >
                煙測導入
              </button>
              <button
                type="button"
                disabled={
                  pipelineBusy ||
                  !selectionValid ||
                  (!forceImport && diffReport?.importGate !== "passed")
                }
                onClick={() =>
                  void runImport(false, {
                    confirmWarnings: importNeedsWarningConfirm,
                    force: forceImport,
                  })
                }
              >
                完整導入
              </button>
              <button
                type="button"
                disabled={isImportRunning}
                onClick={() => void clearImport()}
              >
                清空 import
              </button>
              <button type="button" disabled={pipelineBusy} onClick={() => void refresh()}>
                重新整理
              </button>
            </div>
            {importNeedsWarningConfirm && !forceImport ? (
              <p className="catalog-dev-muted">
                目前 diff 有 {diffWarningCount} 則 warnings；匯入時會一併確認。
              </p>
            ) : null}
            {forceImport ? (
              <p className="catalog-dev-muted catalog-dev-warning">
                強制導入已啟用：將略過 validation / diff gate、warnings 確認；缺漏 locale 以既有譯文 fallback 補齊。
              </p>
            ) : null}
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>進度</dt>
                <dd>
                  {[importStatus.state, phaseLabel(importStatus.phase)]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt>Gate</dt>
                <dd>{importStatus.importGate || diffReport?.importGate || "—"}</dd>
              </div>
              <div>
                <dt>本次範圍</dt>
                <dd>{formatDomains(importStatus.selectedDomains)}</dd>
              </div>
              <div>
                <dt>訊息</dt>
                <dd>{importStatus.message || "—"}</dd>
              </div>
            </dl>
            {importReport?.dbReimport?.domains?.length ? (
              <ul className="catalog-dev-pipeline-domains">
                {importReport.dbReimport.domains.map((domain) => (
                  <li key={domain.domain}>
                    <strong>{DOMAIN_LABELS[domain.domain] ?? domain.domain}</strong> ·{" "}
                    {domain.resources.join(", ")} · rows {domain.rowCounts.join(", ")}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        </>
      ) : null}

      {activeTab === "fetch" ? (
        <InventoryList
          title="Staging 資料域"
          emptyMessage="尚無 staging artifact。"
          items={domains.map((domain) => ({
            domain: domain.domain,
            summaryLabel: domain.summaryLabel,
            samplePaths: domain.samplePaths,
          }))}
        />
      ) : null}

      {activeTab === "clean" ? (
        <InventoryList
          title="Normalized 資料域"
          emptyMessage="尚無 normalized 輸出。"
          items={normalizedDomains.map((domain) => ({
            domain: domain.domain,
            summaryLabel: domain.summaryLabel,
            samplePaths: domain.samplePaths,
          }))}
        />
      ) : null}
    </div>
  );
}

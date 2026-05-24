import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  getCatalogDiffReport,
  getCatalogDiffStatus,
  getCatalogFetchManifest,
  getCatalogFetchStatus,
  getCatalogProcessStatus,
  getCatalogValidationSummary,
  listPoe2dbNormalizedDomains,
  listPoe2dbStagingDomains,
  startCatalogDiff,
  startCatalogFetch,
  startCatalogProcess,
} from "../../src/api/tauri";
import { appLog } from "../../src/shared/appLog";
import type {
  CatalogDiffReport,
  CatalogDiffStatus,
  CatalogFetchDomainId,
  CatalogFetchManifest,
  CatalogFetchStagingDomainSummary,
  CatalogFetchStatus,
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
      domains: CatalogFetchStagingDomainSummary[];
      normalizedDomains: CatalogNormalizedDomainSummary[];
    }
  | { kind: "error"; message: string };

type PipelineTab = "fetch" | "clean" | "future";

const IDLE_PROCESS_STATUS: CatalogProcessStatus = {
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

function progressSummary(status: CatalogFetchStatus): {
  discovered: number;
  processed: number;
  completed: number;
  skipped: number;
  fetchFailures: number;
  parseFailures: number;
} {
  const discovered = status.discoveredTotal ?? 0;
  const completed = status.completedCount ?? 0;
  const skipped = status.skippedCount ?? 0;
  const fetchFailures = status.fetchFailureCount ?? 0;
  const parseFailures = status.parseFailureCount ?? 0;
  const processed = completed + skipped + fetchFailures + parseFailures;
  return { discovered, processed, completed, skipped, fetchFailures, parseFailures };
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
  const [selectedDomains, setSelectedDomains] =
    useState<CatalogFetchDomainId[]>(ALL_DOMAIN_IDS);
  const [selectedLocales, setSelectedLocales] =
    useState<CatalogLocaleId[]>(ALL_LOCALE_IDS);

  const refresh = useCallback(async () => {
    appLog.debug("catalog-dev-ui-pipeline", "refresh.begin");
    try {
      const [status, processStatus, manifest, validationSummary, diffStatus, diffReport, domains, normalizedDomains] =
        await Promise.all([
          getCatalogFetchStatus(),
          getCatalogProcessStatus(),
          getCatalogFetchManifest(),
          getCatalogValidationSummary(),
          getCatalogDiffStatus(),
          getCatalogDiffReport(),
          listPoe2dbStagingDomains(),
          listPoe2dbNormalizedDomains(),
        ]);
      setState({
        kind: "ready",
        status,
        processStatus,
        manifest,
        validationSummary,
        diffStatus,
        diffReport,
        domains,
        normalizedDomains,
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
        setState((current) =>
          current.kind === "ready"
            ? { ...current, status: event.payload }
            : current,
        );
        if (event.payload.state !== "running") {
          setFetchBusy(false);
          void refresh();
        }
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

    return () => {
      disposed = true;
      void unlistenPromise.then((unlisten) => unlisten());
      void unlistenProcessPromise.then((unlisten) => unlisten());
      void unlistenDiffPromise.then((unlisten) => unlisten());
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
    resume = false,
    domainOverride?: CatalogFetchDomainId[],
    localeOverride?: CatalogLocaleId[],
  ) => {
    const domains = domainOverride ?? selectedDomains;
    const locales = localeOverride ?? selectedLocales;
    setFetchBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "fetch.start", {
      smoke,
      resume,
      domains: smoke ? undefined : domains,
      locales,
    });
    try {
      const status = await startCatalogFetch({
        smoke,
        resume,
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
              manifest: null,
              validationSummary: null,
              diffReport: null,
              domains: [],
              normalizedDomains: [],
            },
      );
    } catch (error) {
      setFetchBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "fetch.failed", { message });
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
              manifest: null,
              validationSummary: null,
              diffReport: null,
              domains: [],
              normalizedDomains: [],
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
              domains: [],
              normalizedDomains: [],
            },
      );
    } catch (error) {
      setDiffBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "diff.failed", { message });
      setState({ kind: "error", message });
    }
  };

  if (state.kind === "loading") {
    return <p className="catalog-dev-muted">正在載入管線狀態…</p>;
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

  const { status, processStatus, manifest, validationSummary, diffStatus, diffReport, domains, normalizedDomains } =
    state;
  const isFetchRunning = status.state === "running" || fetchBusy;
  const isProcessRunning = processStatus.state === "running" || processBusy;
  const isDiffRunning = diffStatus.state === "running" || diffBusy;
  const pipelineBusy = isFetchRunning || isProcessRunning || isDiffRunning;
  const canResume = status.state === "failed" && !pipelineBusy;
  const resumeDomains =
    status.selectedDomains && status.selectedDomains.length > 0
      ? status.selectedDomains
      : selectedDomains;
  const progress = progressSummary(status);
  const discovering = isFetchRunning && status.phase === "discover" && !status.discoveryComplete;
  const progressPercent =
    !discovering && progress.discovered > 0
      ? Math.min(100, Math.round((progress.processed / progress.discovered) * 100))
      : 0;
  const pickerDisabled = pipelineBusy;
  const selectionValid = selectedDomains.length > 0 && selectedLocales.length > 0;

  return (
    <div className="catalog-dev-pipeline">
      <div className="catalog-dev-pipeline-tabs" role="tablist" aria-label="資料管線步驟">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "fetch"}
          className={activeTab === "fetch" ? "is-active" : ""}
          onClick={() => setActiveTab("fetch")}
        >
          抓取
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "clean"}
          className={activeTab === "clean" ? "is-active" : ""}
          onClick={() => setActiveTab("clean")}
        >
          清洗
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "future"}
          className={activeTab === "future" ? "is-disabled" : ""}
          onClick={() => setActiveTab("future")}
        >
          Diff / 後續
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
              {canResume ? (
                <button
                  type="button"
                  disabled={pipelineBusy}
                  onClick={() => void runFetch(status.mode !== "smoke", true, resumeDomains)}
                >
                  繼續抓取（Resume）
                </button>
              ) : null}
              <button type="button" disabled={pipelineBusy} onClick={() => void refresh()}>
                重新整理
              </button>
            </div>
          </section>

          <section className="catalog-dev-pipeline-section">
            <h3>抓取狀態</h3>
            {isFetchRunning || progress.discovered > 0 || status.discoveryComplete ? (
              <div className="catalog-dev-pipeline-progress">
                {discovering ? (
                  <p className="catalog-dev-muted catalog-dev-pipeline-discovering">
                    正在發現待抓取連結… {status.message || phaseLabel(status.phase)}
                    {status.locale ? `（${status.locale}）` : ""}
                  </p>
                ) : (
                  <>
                    <div className="catalog-dev-pipeline-progress-bar">
                      <div
                        className="catalog-dev-pipeline-progress-fill"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <dl className="catalog-dev-pipeline-dl">
                      <div>
                        <dt>處理進度</dt>
                        <dd>
                          {progress.processed} / {progress.discovered}
                          {`（${progressPercent}%）`}
                        </dd>
                      </div>
                      <div>
                        <dt>成功寫入</dt>
                        <dd>{progress.completed}</dd>
                      </div>
                      <div>
                        <dt>略過（Resume）</dt>
                        <dd>{progress.skipped}</dd>
                      </div>
                      <div>
                        <dt>抓取失敗</dt>
                        <dd>{progress.fetchFailures}</dd>
                      </div>
                      <div>
                        <dt>解析失敗</dt>
                        <dd>{progress.parseFailures}</dd>
                      </div>
                    </dl>
                  </>
                )}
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
                  {status.resume ? " · 續跑" : ""}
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

          {manifest ? (
            <section className="catalog-dev-pipeline-section">
              <h3>上次 manifest</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>結果</dt>
                  <dd>
                    {manifest.state} · {manifest.mode}
                    {manifest.resume ? " · 續跑" : ""} · 硬失敗 {manifest.hardFailureCount}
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
                  <dt>成功 / 發現</dt>
                  <dd>
                    {manifest.completedCount ?? 0} / {manifest.discoveredTotal ?? "—"}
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
                  <dd>{manifest.errorCount}</dd>
                </div>
              </dl>
              {manifest.errors.length > 0 ? (
                <ul className="catalog-dev-pipeline-errors">
                  {manifest.errors.map((error) => (
                    <li key={`${error.domain}-${error.locale}-${error.at}-${error.message}`}>
                      [{DOMAIN_LABELS[error.domain] ?? error.domain}/{error.locale}
                      {error.errorKind ? ` · ${error.errorKind}` : ""}] {error.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="catalog-dev-muted">無錯誤紀錄。</p>
              )}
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
              <div>
                <dt>錯誤 / 警告</dt>
                <dd>
                  {processStatus.errorCount ?? 0} / {processStatus.warningCount ?? 0}
                </dd>
              </div>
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
              {(validationSummary.errors?.length ?? 0) > 0 ? (
                <ul className="catalog-dev-pipeline-errors">
                  {validationSummary.errors?.slice(0, 10).map((error) => (
                    <li key={`${error.domain}-${error.code}-${error.recordId}-${error.message}`}>
                      [{DOMAIN_LABELS[error.domain] ?? error.domain}] {error.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="catalog-dev-muted">無 blocking 錯誤。</p>
              )}
            </section>
          ) : null}
        </>
      ) : null}

      {activeTab === "future" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>Diff 報告</h2>
            <p className="catalog-dev-muted">
              以目前 <code>data/catalog.db</code> 為 baseline，對比{" "}
              <code>data/poe2db-normalized/</code>，產出{" "}
              <code>data/poe2db-diff/diff-report.json</code> 供 I029-04 匯入 gate 使用。
            </p>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runDiff(true)}
              >
                煙測 Diff
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runDiff(false)}
              >
                完整 Diff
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
              <div>
                <dt>錯誤 / 警告 / Info</dt>
                <dd>
                  {diffStatus.errorCount ?? diffReport?.totals.errorCount ?? 0} /{" "}
                  {diffStatus.warningCount ?? diffReport?.totals.warningCount ?? 0} /{" "}
                  {diffStatus.infoCount ?? diffReport?.totals.infoCount ?? 0}
                </dd>
              </div>
              <div>
                <dt>訊息</dt>
                <dd>{diffStatus.message || "—"}</dd>
              </div>
            </dl>
          </section>

          {diffReport ? (
            <section className="catalog-dev-pipeline-section">
              <h3>Diff 摘要</h3>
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
              {(diffReport.blockingIssues?.length ?? 0) > 0 ? (
                <ul className="catalog-dev-pipeline-errors">
                  {diffReport.blockingIssues?.map((issue) => (
                    <li key={`${issue.code}-${issue.message}`}>{issue.message}</li>
                  ))}
                </ul>
              ) : null}
              {(diffReport.changes?.length ?? 0) > 0 ? (
                <ul className="catalog-dev-pipeline-errors">
                  {diffReport.changes.slice(0, 12).map((change) => (
                    <li
                      key={`${change.domain}-${change.kind}-${change.recordId}-${change.code}-${change.message}`}
                    >
                      [{change.severity}/{DOMAIN_LABELS[change.domain] ?? change.domain}]{" "}
                      {change.message}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="catalog-dev-muted">無 diff 變更紀錄。</p>
              )}
            </section>
          ) : null}

          <section className="catalog-dev-pipeline-section">
            <h3>後續</h3>
            <p className="catalog-dev-muted">
              I029-04 將依 <code>importGate: passed</code> 與人工確認後，把 normalized JSON 導入
              catalog.db。
            </p>
          </section>
        </>
      ) : null}

      <InventoryList
        title="Normalized 資料域"
        emptyMessage="尚無 normalized 輸出。"
        items={normalizedDomains.map((domain) => ({
          domain: domain.domain,
          summaryLabel: domain.summaryLabel,
          samplePaths: domain.samplePaths,
        }))}
      />

      <InventoryList
        title="Staging 資料域"
        emptyMessage="尚無 staging artifact。"
        items={domains.map((domain) => ({
          domain: domain.domain,
          summaryLabel: domain.summaryLabel,
          samplePaths: domain.samplePaths,
        }))}
      />
    </div>
  );
}

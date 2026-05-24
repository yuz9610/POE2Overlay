import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  getCatalogFetchManifest,
  getCatalogFetchStatus,
  listPoe2dbStagingDomains,
  startCatalogFetch,
} from "../../src/api/tauri";
import { appLog } from "../../src/shared/appLog";
import type {
  CatalogFetchDomainId,
  CatalogFetchManifest,
  CatalogFetchStagingDomainSummary,
  CatalogFetchStatus,
} from "../../src/types";

type PipelineLoadState =
  | { kind: "loading" }
  | {
      kind: "ready";
      status: CatalogFetchStatus;
      manifest: CatalogFetchManifest | null;
      domains: CatalogFetchStagingDomainSummary[];
    }
  | { kind: "error"; message: string };

const FETCH_DOMAIN_OPTIONS: { id: CatalogFetchDomainId; label: string }[] = [
  { id: "areas", label: "區域" },
  { id: "skills", label: "技能" },
  { id: "item-bases", label: "物品基底" },
  { id: "modifiers", label: "詞綴" },
];

const DOMAIN_LABELS: Record<string, string> = Object.fromEntries(
  FETCH_DOMAIN_OPTIONS.map((option) => [option.id, option.label]),
);

const ALL_DOMAIN_IDS = FETCH_DOMAIN_OPTIONS.map((option) => option.id);

const PHASE_LABELS: Record<string, string> = {
  init: "初始化",
  discover: "發現總量",
  areas: "區域",
  skills: "技能",
  "item-bases": "物品基底",
  modifiers: "詞綴",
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
    entry: "https://poe2db.tw/{tw|cn|us}/Act",
    smoke: "Act 索引 → The_Riverbank 單頁 × 3 locale",
  },
  {
    id: "skills",
    label: "技能",
    entry:
      "Skill_Gems / Support_Gems / Spirit_Gems / Lineage_Supports 索引 → 宝石页",
    smoke: "Boneshatter 單頁 × 3 locale（煙測不抓索引 artifact）",
  },
  {
    id: "item-bases",
    label: "物品基底",
    entry: "內建 26 類 slug（Claws、Bows…）→ https://poe2db.tw/{locale}/{slug}",
    smoke: "Claws × 3 locale",
  },
  {
    id: "modifiers",
    label: "詞綴",
    entry: "https://poe2db.tw/{locale}/Modifiers → 各類 #ModifiersCalc",
    smoke: "Modifiers 索引 → Claws#ModifiersCalc × 3 locale",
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

export function PipelinePanel() {
  const [state, setState] = useState<PipelineLoadState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [selectedDomains, setSelectedDomains] =
    useState<CatalogFetchDomainId[]>(ALL_DOMAIN_IDS);

  const refresh = useCallback(async () => {
    appLog.debug("catalog-dev-ui-pipeline", "refresh.begin");
    try {
      const [status, manifest, domains] = await Promise.all([
        getCatalogFetchStatus(),
        getCatalogFetchManifest(),
        listPoe2dbStagingDomains(),
      ]);
      setState({ kind: "ready", status, manifest, domains });
      appLog.debug("catalog-dev-ui-pipeline", "refresh.ready", {
        state: status.state,
        artifactDomains: domains.length,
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
          setBusy(false);
          void refresh();
        }
      },
    );

    return () => {
      disposed = true;
      void unlistenPromise.then((unlisten) => unlisten());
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

  const runFetch = async (
    smoke: boolean,
    resume = false,
    domainOverride?: CatalogFetchDomainId[],
  ) => {
    const domains = domainOverride ?? selectedDomains;
    setBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "fetch.start", {
      smoke,
      resume,
      domains: smoke ? undefined : domains,
    });
    try {
      const status = await startCatalogFetch({
        smoke,
        resume,
        domains: smoke ? undefined : domains,
      });
      setState((current) =>
        current.kind === "ready"
          ? { ...current, status }
          : { kind: "ready", status, manifest: null, domains: [] },
      );
    } catch (error) {
      setBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "fetch.failed", { message });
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

  const { status, manifest, domains } = state;
  const isRunning = status.state === "running" || busy;
  const canResume = status.state === "failed" && !isRunning;
  const resumeDomains =
    status.selectedDomains && status.selectedDomains.length > 0
      ? status.selectedDomains
      : selectedDomains;
  const progress = progressSummary(status);
  const discovering = isRunning && status.phase === "discover" && !status.discoveryComplete;
  const progressPercent =
    !discovering && progress.discovered > 0
      ? Math.min(100, Math.round((progress.processed / progress.discovered) * 100))
      : 0;

  return (
    <div className="catalog-dev-pipeline">
      <section className="catalog-dev-pipeline-section">
        <h2>Poe2DB 抓取</h2>
        <p className="catalog-dev-muted">
          在背景執行 <code>scripts/fetch_poe2db_catalog.ps1</code>，輸出至{" "}
          <code>data/poe2db-staging/</code>。
        </p>
        <div className="catalog-dev-pipeline-domain-picker">
          <p className="catalog-dev-muted">完整抓取範圍（煙測固定全部；勾選不受上次執行結果影響）：</p>
          <div className="catalog-dev-pipeline-domain-options">
            {FETCH_DOMAIN_OPTIONS.map((option) => (
              <label key={option.id} className="catalog-dev-pipeline-domain-option">
                <input
                  type="checkbox"
                  checked={selectedDomains.includes(option.id)}
                  disabled={isRunning}
                  onChange={() => toggleDomain(option.id)}
                />
                {option.label}
              </label>
            ))}
          </div>
        </div>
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
            disabled={isRunning}
            onClick={() => void runFetch(true)}
          >
            煙測抓取
          </button>
          <button
            type="button"
            disabled={isRunning || selectedDomains.length === 0}
            onClick={() => void runFetch(false)}
          >
            完整抓取
          </button>
          {canResume ? (
            <button
              type="button"
              disabled={isRunning}
              onClick={() => void runFetch(status.mode !== "smoke", true, resumeDomains)}
            >
              繼續抓取（Resume）
            </button>
          ) : null}
          <button type="button" disabled={isRunning} onClick={() => void refresh()}>
            重新整理
          </button>
        </div>
      </section>

      <section className="catalog-dev-pipeline-section">
        <h3>狀態</h3>
        {isRunning || progress.discovered > 0 || status.discoveryComplete ? (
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
            <dt>本次執行範圍</dt>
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

      <section className="catalog-dev-pipeline-section">
        <h3>Staging 資料域</h3>
        {domains.length === 0 ? (
          <p className="catalog-dev-muted">尚無 staging artifact。</p>
        ) : (
          <ul className="catalog-dev-pipeline-domains">
            {domains.map((domain) => (
              <li key={domain.domain}>
                <strong>{DOMAIN_LABELS[domain.domain] ?? domain.domain}</strong> ·{" "}
                {domain.artifactCount} 個 artifact
                {domain.samplePaths.length > 0 ? (
                  <ul>
                    {domain.samplePaths.map((path) => (
                      <li key={path}>
                        <code>{path}</code>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

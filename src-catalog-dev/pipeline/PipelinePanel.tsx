import { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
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
import { CatalogBrowser } from "../browse/CatalogBrowser";
import type {
  CatalogDiffReport,
  CatalogDiffStatus,
  CatalogDevBrowseDomainId,
  CatalogFetchDomainId,
  CatalogFetchEvent,
  CatalogFetchManifest,
  CatalogFetchManifestSummary,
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

type PipelineTab = "fetch" | "clean" | "generate" | "diff" | "edit" | "publish";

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

const FETCH_DOMAIN_IDS: readonly CatalogFetchDomainId[] = [
  "areas",
  "skills",
  "item-bases",
  "modifiers",
] as const;

const LOCALE_IDS: readonly CatalogLocaleId[] = ["zh-TW", "zh-CN", "en"] as const;

const ALL_DOMAIN_IDS = [...FETCH_DOMAIN_IDS];
const ALL_LOCALE_IDS = [...LOCALE_IDS];

function domainLabel(t: TFunction, id: string): string {
  return t(`pipeline.domain.${id}`, { defaultValue: id });
}

function localeLabel(t: TFunction, id: string): string {
  return t(`pipeline.locale.${id}`, { defaultValue: id });
}

function phaseLabel(t: TFunction, phase: string): string {
  if (!phase) {
    return phase;
  }
  return t(`pipeline.phase.${phase}`, { defaultValue: phase });
}

function fetchDomainOptions(
  t: TFunction,
): { id: CatalogFetchDomainId; label: string }[] {
  return FETCH_DOMAIN_IDS.map((id) => ({ id, label: domainLabel(t, id) }));
}

function statusLabel(t: TFunction, status: CatalogFetchStatus): string {
  const parts = [status.state, phaseLabel(t, status.phase)].filter(Boolean);
  if (status.locale) {
    parts.push(status.locale);
  }
  return parts.join(" · ");
}

function formatDomains(
  t: TFunction,
  domains: CatalogFetchDomainId[] | undefined,
): string {
  if (!domains || domains.length === 0) {
    return "—";
  }
  return domains.map((domain) => domainLabel(t, domain)).join("、");
}

interface DomainEntryPoint {
  id: CatalogFetchDomainId;
  label: string;
  entry: string;
  smoke: string;
}

function domainEntryPoints(t: TFunction): DomainEntryPoint[] {
  return [
    {
      id: "areas",
      label: domainLabel(t, "areas"),
      entry: t("pipeline.fetch.domainEntry.areas"),
      smoke: t("pipeline.fetch.domainEntry.areasSmoke"),
    },
    {
      id: "skills",
      label: domainLabel(t, "skills"),
      entry: t("pipeline.fetch.domainEntry.skills"),
      smoke: t("pipeline.fetch.domainEntry.skillsSmoke"),
    },
    {
      id: "item-bases",
      label: domainLabel(t, "item-bases"),
      entry: t("pipeline.fetch.domainEntry.itemBases"),
      smoke: t("pipeline.fetch.domainEntry.itemBasesSmoke"),
    },
    {
      id: "modifiers",
      label: domainLabel(t, "modifiers"),
      entry: t("pipeline.fetch.domainEntry.modifiers"),
      smoke: t("pipeline.fetch.domainEntry.modifiersSmoke"),
    },
  ];
}

function fetchEventCoverageDomain(relativePath?: string): string | null {
  if (!relativePath) {
    return null;
  }
  if (relativePath.startsWith("areas/pages/")) {
    return "areas-pages";
  }
  if (relativePath.startsWith("areas/sections/")) {
    return "areas-sections";
  }
  if (relativePath.startsWith("areas/section-index.")) {
    return "areas-section-index";
  }
  if (relativePath.startsWith("skills/pages/")) {
    return "skills-pages";
  }
  if (relativePath.startsWith("skills/index/") || relativePath.startsWith("skills/indexes/")) {
    return "skills-index";
  }
  if (relativePath.startsWith("item-bases/categories/")) {
    return "item-bases";
  }
  if (relativePath.startsWith("modifiers/categories/")) {
    return "modifiers";
  }
  return null;
}

function buildLiveCoverageSummaries(
  events: CatalogFetchEvent[],
): CatalogFetchManifestSummary[] {
  const counts = new Map<string, CatalogFetchManifestSummary>();
  for (const event of events) {
    if (event.kind !== "completed") {
      continue;
    }
    const domain = fetchEventCoverageDomain(event.relativePath);
    if (!domain || !event.locale) {
      continue;
    }
    const key = `${domain}|${event.locale}`;
    const current = counts.get(key) ?? {
      domain,
      locale: event.locale,
      artifactCount: 0,
      rowCount: 0,
    };
    current.artifactCount += 1;
    current.rowCount += 1;
    counts.set(key, current);
  }
  return [...counts.values()];
}

function mergeCoverageSummaries(
  ...groups: Array<CatalogFetchManifestSummary[] | undefined>
): CatalogFetchManifestSummary[] {
  const merged = new Map<string, CatalogFetchManifestSummary>();
  for (const group of groups) {
    for (const summary of group ?? []) {
      const key = `${summary.domain}|${summary.locale}`;
      const current = merged.get(key);
      if (!current) {
        merged.set(key, { ...summary });
        continue;
      }
      current.artifactCount = Math.max(current.artifactCount, summary.artifactCount);
      current.rowCount = Math.max(current.rowCount, summary.rowCount);
    }
  }
  return [...merged.values()];
}

function hasProcessState(status: { state?: string; phase?: string; message?: string }): boolean {
  return Boolean(status.state && status.state !== "idle");
}

function formatLocales(
  t: TFunction,
  locales: CatalogLocaleId[] | undefined,
): string {
  if (!locales || locales.length === 0) {
    return "—";
  }
  return locales.map((locale) => localeLabel(t, locale)).join("、");
}

function formatPipelineStats(stats: { label: string; value: number }[] | undefined): string {
  if (!stats || stats.length === 0) {
    return "—";
  }
  return stats.map((stat) => `${stat.label} ${stat.value}`).join(" · ");
}

function formatCompactList(values: string[] | undefined): string {
  if (!values || values.length === 0) {
    return "—";
  }
  return values.join(", ");
}

function sumNumbers(values: number[] | undefined): number {
  if (!values || values.length === 0) {
    return 0;
  }
  return values.reduce((total, value) => total + value, 0);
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
  const { t } = useTranslation();
  if (discovering) {
    return (
      <p className="catalog-dev-muted catalog-dev-pipeline-discovering">
        {discoverMessage || t("pipeline.fetch.progress.discovering")}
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
        aria-label={t("pipeline.fetch.progress.ariaLabel", {
          completed: progress.completed,
          failed: progress.failed,
          pending: progress.pending,
        })}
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
          <dt>{t("pipeline.fetch.progress.total")}</dt>
          <dd>{progress.total}</dd>
        </div>
        <div>
          <dt>{t("pipeline.fetch.progress.completed")}</dt>
          <dd>{progress.completed}</dd>
        </div>
        <div>
          <dt>{t("pipeline.fetch.progress.pending")}</dt>
          <dd>{progress.pending}</dd>
        </div>
        <PipelineStatLink
          label={t("pipeline.fetch.progress.fetchFailures")}
          count={progress.fetchFailures}
          onOpen={onOpenFetchFailures}
        />
        <PipelineStatLink
          label={t("pipeline.fetch.progress.parseFailures")}
          count={progress.parseFailures}
          onOpen={onOpenParseFailures}
        />
        <PipelineStatLink
          label={t("pipeline.fetch.progress.newWrites")}
          count={newWriteCount}
          onOpen={onOpenCompletedEvents}
        />
      </dl>
    </>
  );
}

function DomainLocalePicker({
  selectedDomains,
  disabled,
  onToggleDomain,
}: {
  selectedDomains: CatalogFetchDomainId[];
  disabled: boolean;
  onToggleDomain: (domain: CatalogFetchDomainId) => void;
}) {
  const { t } = useTranslation();
  const options = useMemo(() => fetchDomainOptions(t), [t]);
  return (
    <div className="catalog-dev-pipeline-domain-picker">
      <p className="catalog-dev-muted">{t("pipeline.domainPicker.hint")}</p>
      <div className="catalog-dev-pipeline-domain-options">
        {options.map((option) => (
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
  const { t } = useTranslation();
  return (
    <section className="catalog-dev-pipeline-section">
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="catalog-dev-muted">{emptyMessage}</p>
      ) : (
        <ul className="catalog-dev-pipeline-domains">
          {items.map((item) => (
            <li key={item.domain}>
              <strong>{domainLabel(t, item.domain)}</strong>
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



export function PipelinePanel({ locale }: { locale: CatalogLocaleId }) {
  const { t } = useTranslation();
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
  const [editBrowseDomain, setEditBrowseDomain] =
    useState<CatalogDevBrowseDomainId>("areas");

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
        appLog.debug("catalog-dev-ui-pipeline", "status.changed", {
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

  const clearStaging = async (domainsToClear?: CatalogFetchDomainId[]) => {
    const scopeText =
      domainsToClear && domainsToClear.length > 0
        ? t("pipeline.confirm.clearStagingScopeSelected", {
            domains: formatDomains(t, domainsToClear),
          })
        : t("pipeline.confirm.clearStagingScopeAll");
    if (
      !window.confirm(
        t("pipeline.confirm.clearStaging", { scope: scopeText }),
      )
    ) {
      return;
    }
    appLog.info("catalog-dev-ui-pipeline", "staging.clear", { domains: domainsToClear });
    try {
      await clearPoe2dbStaging(
        domainsToClear && domainsToClear.length > 0 ? { domains: domainsToClear } : undefined,
      );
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
    if (!window.confirm(t("pipeline.confirm.clearNormalized"))) {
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
    if (!window.confirm(t("pipeline.confirm.clearDiff"))) {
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
    if (!window.confirm(t("pipeline.confirm.clearImport"))) {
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
    appLog.info("catalog-dev-ui-pipeline", "generate.start", {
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
      appLog.warn("catalog-dev-ui-pipeline", "generate.failed", { message });
      setState({ kind: "error", message });
    }
  };

  const runPublish = async () => {
    if (!window.confirm(t("pipeline.confirm.publish"))) {
      return;
    }
    setImportBusy(true);
    appLog.info("catalog-dev-ui-pipeline", "publish.start", {
      candidate: "data/stage/catalog.db",
      runtime: "data/catalog.db",
      backup: "data/stage/catalog.db.backup",
    });
    try {
      const importStatus = await startCatalogImport({
        smoke: false,
        publish: true,
        domains: selectedDomains,
        locales: selectedLocales,
      });
      setState((current) =>
        current.kind === "ready" ? { ...current, importStatus } : current,
      );
    } catch (error) {
      setImportBusy(false);
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("catalog-dev-ui-pipeline", "publish.failed", { message });
      setState({ kind: "error", message });
    }
  };

  if (state.kind === "loading") {
    return <p className="catalog-dev-muted">{t("pipeline.loading")}</p>;
  }

  if (state.kind === "error") {
    return (
      <div className="catalog-dev-pipeline">
        <p className="catalog-dev-error">{state.message}</p>
        <button type="button" onClick={() => void refresh()}>
          {t("pipeline.retry")}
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
  const hasStagingArtifacts =
    domains.some((domain) => domain.artifactCount > 0) ||
    Boolean(manifest) ||
    Boolean(fetchRun) ||
    fetchEvents.length > 0 ||
    hasProcessState(status);
  const selectedDomainsWithArtifacts = domains
    .filter((domain) =>
      selectedDomains.includes(domain.domain as CatalogFetchDomainId) && domain.artifactCount > 0,
    )
    .map((domain) => domain.domain as CatalogFetchDomainId);
  const hasSelectedStagingArtifacts = selectedDomainsWithArtifacts.length > 0;
  const hasNormalizedArtifacts =
    normalizedDomains.length > 0 || Boolean(validationSummary) || hasProcessState(processStatus);
  const hasDiffArtifacts = Boolean(diffReport) || hasProcessState(diffStatus);
  const hasImportArtifacts = Boolean(importReport) || hasProcessState(importStatus);
  const diffWarningCount = diffReport?.totals.warningCount ?? diffStatus.warningCount ?? 0;
  const importNeedsWarningConfirm = diffWarningCount > 0;
  const pageGaps = manifest?.pageCoverageGaps ?? [];
  const pageExtras = manifest?.pageCoverageExtras ?? [];
  const pageGapCount = manifestPageCoverageGapCount(pageGaps, pageExtras);
  const failureCount = (fetchRun?.fetchFailureCount ?? status.fetchFailureCount ?? 0)
    + (fetchRun?.parseFailureCount ?? status.parseFailureCount ?? 0);
  const retryDomains =
    fetchRun?.selectedDomains && fetchRun.selectedDomains.length > 0
      ? fetchRun.selectedDomains
      : status.selectedDomains && status.selectedDomains.length > 0
        ? status.selectedDomains
        : selectedDomains;
  const progress = fetchStatusProgress(status);
  const diskCoverageSummaries = domains.flatMap((domain) => domain.summaries ?? []);
  const liveCoverageSummaries = buildLiveCoverageSummaries(fetchEvents);
  const coverageSummaries = mergeCoverageSummaries(
    diskCoverageSummaries,
    manifest?.summaries,
    liveCoverageSummaries,
  );
  const coverageLocales = [
    ...new Set([
      ...coverageSummaries.map((summary) => summary.locale),
      ...(manifest?.locales ?? []),
      ...selectedLocales,
    ]),
  ];
  const localeCoverageRows = buildLocaleCoverageMatrix(coverageSummaries, coverageLocales);
  const localeCoverageGaps = pageGapCount > 0 ? pageGapCount : localeCoverageGapCount(localeCoverageRows);
  const diffDomainRows = diffReport?.domains ? Object.entries(diffReport.domains) : [];
  const importDomainRows = importReport?.dbReimport?.domains ?? [];
  const canRetryFailed = !pipelineBusy && (failureCount > 0 || localeCoverageGaps > 0);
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

  const entryPoints = domainEntryPoints(t);

  return (
    <div className="catalog-dev-pipeline">
      <div
        className="catalog-dev-pipeline-tabs"
        role="tablist"
        aria-label={t("pipeline.tabsLabel")}
      >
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
          {t("pipeline.tab.fetch")}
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
          {t("pipeline.tab.clean")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "generate"}
          className={activeTab === "generate" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("generate");
          }}
        >
          {t("pipeline.tab.generate")}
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
          {t("pipeline.tab.diff")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "edit"}
          className={activeTab === "edit" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("edit");
          }}
        >
          {t("pipeline.tab.edit")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "publish"}
          className={activeTab === "publish" ? "is-active" : ""}
          onClick={() => {
            setDetailView(null);
            setActiveTab("publish");
          }}
        >
          {t("pipeline.tab.publish")}
        </button>
      </div>

      <DomainLocalePicker
        selectedDomains={selectedDomains}
        disabled={pickerDisabled}
        onToggleDomain={toggleDomain}
      />

      {activeTab === "fetch" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>{t("pipeline.fetch.heading")}</h2>
            <p className="catalog-dev-muted">{t("pipeline.fetch.description")}</p>
            <details className="catalog-dev-pipeline-entry-points">
              <summary>{t("pipeline.fetch.entryPointsSummary")}</summary>
              <ul>
                {entryPoints.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.label}</strong> · {entry.entry}
                    <br />
                    <span className="catalog-dev-muted">
                      {t("pipeline.fetch.smokeLabel", { smoke: entry.smoke })}
                    </span>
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
                {t("pipeline.fetch.actions.smoke")}
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runFetch(false)}
              >
                {t("pipeline.fetch.actions.full")}
              </button>
              {canRetryFailed ? (
                <button
                  type="button"
                  disabled={pipelineBusy}
                  onClick={() => void runFetch(status.mode === "smoke", true, retryDomains)}
                >
                  {t("pipeline.fetch.actions.retry")}
                </button>
              ) : null}
              <button
                type="button"
                disabled={!isFetchRunning}
                onClick={() => void stopFetch()}
              >
                {t("pipeline.fetch.actions.stop")}
              </button>
              <button
                type="button"
                disabled={isFetchRunning || !hasSelectedStagingArtifacts}
                onClick={() => void clearStaging(selectedDomainsWithArtifacts)}
              >
                {t("pipeline.fetch.actions.clearSelected")}
              </button>
              <button
                type="button"
                disabled={isFetchRunning || !hasStagingArtifacts}
                onClick={() => void clearStaging()}
              >
                {t("pipeline.fetch.actions.clearAll")}
              </button>
            </div>
          </section>

          <section className="catalog-dev-pipeline-section">
            <h3>{t("pipeline.fetch.statusHeading")}</h3>
            {isFetchRunning || progress.total > 0 || status.discoveryComplete ? (
              <div className="catalog-dev-pipeline-progress">
                <FetchProgressDisplay
                  progress={progress}
                  discovering={discovering}
                  newWriteCount={
                    fetchEvents?.events?.filter((event) => event.kind === "completed").length ?? 0
                  }
                  discoverMessage={t("pipeline.fetch.progress.discoveringWithMessage", {
                    message: status.message || phaseLabel(t, status.phase),
                    locale: status.locale ? `（${status.locale}）` : "",
                  })}
                  onOpenCompletedEvents={() =>
                    void openFetchEventDetail(
                      t("pipeline.fetch.events.completedTitle"),
                      "completed",
                      t("pipeline.fetch.events.completedEmpty"),
                    )
                  }
                  onOpenFetchFailures={() =>
                    void openFetchEventDetail(
                      t("pipeline.fetch.events.fetchFailedTitle"),
                      "fetch_failed",
                      t("pipeline.fetch.events.fetchFailedEmpty"),
                    )
                  }
                  onOpenParseFailures={() =>
                    void openFetchEventDetail(
                      t("pipeline.fetch.events.parseFailedTitle"),
                      "parse_failed",
                      t("pipeline.fetch.events.parseFailedEmpty"),
                    )
                  }
                />
              </div>
            ) : null}
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>{t("pipeline.fetch.statusFields.progress")}</dt>
                <dd>{statusLabel(t, status)}</dd>
              </div>
              <div>
                <dt>{t("pipeline.fetch.statusFields.phase")}</dt>
                <dd>{phaseLabel(t, status.phase) || "—"}</dd>
              </div>
              <div>
                <dt>{t("pipeline.fetch.statusFields.scope")}</dt>
                <dd>{formatDomains(t, status.selectedDomains)}</dd>
              </div>
              <div>
                <dt>{t("pipeline.fetch.statusFields.mode")}</dt>
                <dd>
                  {status.mode || "—"}
                </dd>
              </div>
              <div>
                <dt>{t("pipeline.fetch.statusFields.message")}</dt>
                <dd>{status.message || "—"}</dd>
              </div>
              <div>
                <dt>{t("pipeline.fetch.statusFields.updatedAt")}</dt>
                <dd>{status.updatedAt || "—"}</dd>
              </div>
            </dl>
          </section>

          {fetchRun ? (
            <section className="catalog-dev-pipeline-section">
              <h3>{t("pipeline.fetch.run.heading")}</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>{t("pipeline.fetch.run.startedUpdated")}</dt>
                  <dd>
                    {fetchRun.startedAt} → {fetchRun.updatedAt}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.run.completedTotalPending")}</dt>
                  <dd>
                    {(() => {
                      const runProgress = fetchRunProgress(fetchRun);
                      return `${runProgress.completed} / ${runProgress.total} / ${runProgress.pending}`;
                    })()}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.run.fetchParseFailures")}</dt>
                  <dd>
                    {fetchRun.fetchFailureCount} / {fetchRun.parseFailureCount}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.run.lastState")}</dt>
                  <dd>{fetchRun.lastState}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          {manifest ? (
            <section className="catalog-dev-pipeline-section">
              <h3>{t("pipeline.fetch.manifest.heading")}</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>{t("pipeline.fetch.manifest.result")}</dt>
                  <dd>
                    {t("pipeline.fetch.manifest.resultValue", {
                      state: manifest.state,
                      mode: manifest.mode,
                      count: manifest.hardFailureCount,
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.manifest.scope")}</dt>
                  <dd>{formatDomains(t, manifest.selectedDomains)}</dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.manifest.locales")}</dt>
                  <dd>
                    {manifest.locales?.length
                      ? t("pipeline.fetch.manifest.localesValue", {
                          count: manifest.locales.length,
                          list: manifest.locales.join(", "),
                        })
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.manifest.completedTotalPending")}</dt>
                  <dd>
                    {(() => {
                      const manifestProgress = fetchManifestProgress(manifest);
                      return `${manifestProgress.completed} / ${manifestProgress.total} / ${manifestProgress.pending}`;
                    })()}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.manifest.fetchParseFailures")}</dt>
                  <dd>
                    {manifest.fetchFailureCount ?? 0} / {manifest.parseFailureCount ?? 0}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.fetch.manifest.errors")}</dt>
                  <dd>
                    <PipelineStatLink
                      label={t("pipeline.fetch.coverage.expected")}
                      count={manifest.errorCount}
                      onOpen={() =>
                        openDetail({
                          title: t("pipeline.fetch.manifest.errorsTitle"),
                          items: manifestErrorDetailItems(manifest.errors),
                          emptyMessage: t("pipeline.fetch.manifest.errorsEmpty"),
                        })
                      }
                    />
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          <section className="catalog-dev-pipeline-section">
            <h3>{t("pipeline.fetch.coverage.heading")}</h3>
            {localeCoverageRows.length > 0 ? (
              <>
                {localeCoverageGaps > 0 ? (
                  <p className="catalog-dev-pipeline-alert">
                    {t("pipeline.fetch.coverage.gapsAlert", { count: localeCoverageGaps })}
                    <PipelineStatLink
                      label={t("pipeline.fetch.coverage.gapsLink")}
                      count={localeCoverageGaps}
                      onOpen={() =>
                        openDetail({
                          title: t("pipeline.fetch.coverage.gapsTitle"),
                          items: [
                            ...pageCoverageGapItems(pageGaps),
                            ...pageCoverageExtraItems(pageExtras),
                            ...(pageGapCount > 0 ? [] : localeCoverageGapItems(localeCoverageRows)),
                          ],
                          emptyMessage: t("pipeline.fetch.coverage.gapsEmpty"),
                        })
                      }
                    />
                  </p>
                ) : (
                  <p className="catalog-dev-muted">{t("pipeline.fetch.coverage.equal")}</p>
                )}
                <div className="catalog-dev-pipeline-table-wrap">
                  <table className="catalog-dev-pipeline-table catalog-dev-pipeline-coverage-table">
                    <thead>
                      <tr>
                        <th>{t("pipeline.fetch.coverage.domain")}</th>
                        {coverageLocales.map((locale) => (
                          <th key={locale}>{locale}</th>
                        ))}
                        <th>{t("pipeline.fetch.coverage.expected")}</th>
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
            ) : (
              <p className="catalog-dev-muted">{t("pipeline.fetch.coverage.empty")}</p>
            )}
          </section>
        </>
      ) : null}

      {activeTab === "clean" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>{t("pipeline.clean.heading")}</h2>
            <p className="catalog-dev-muted">{t("pipeline.clean.description")}</p>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runProcess(true)}
              >
                {t("pipeline.clean.actions.smoke")}
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runProcess(false)}
              >
                {t("pipeline.clean.actions.full")}
              </button>
              <button
                type="button"
                disabled={isProcessRunning || !hasNormalizedArtifacts}
                onClick={() => void clearNormalized()}
              >
                {t("pipeline.clean.actions.clear")}
              </button>
            </div>
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>{t("pipeline.clean.statusFields.progress")}</dt>
                <dd>
                  {[processStatus.state, phaseLabel(t, processStatus.phase)]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt>{t("pipeline.clean.statusFields.scope")}</dt>
                <dd>{formatDomains(t, processStatus.selectedDomains)}</dd>
              </div>
              <div>
                <dt>{t("pipeline.clean.statusFields.locales")}</dt>
                <dd>
                  {processStatus.localeCount
                    ? t("pipeline.clean.statusFields.localesValue", {
                        count: processStatus.localeCount,
                        list: formatLocales(t, processStatus.selectedLocales),
                      })
                    : formatLocales(t, processStatus.selectedLocales)}
                </dd>
              </div>
              <div>
                <dt>{t("pipeline.clean.statusFields.mode")}</dt>
                <dd>{processStatus.mode || "—"}</dd>
              </div>
              <div>
                <dt>{t("pipeline.clean.statusFields.message")}</dt>
                <dd>{processStatus.message || "—"}</dd>
              </div>
              <PipelineStatLink
                label={t("pipeline.clean.statusFields.errors")}
                count={processStatus.errorCount ?? validationSummary?.totals.errorCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: t("pipeline.clean.detail.errorsTitle"),
                    items: validationDetailItems(validationSummary?.errors),
                    emptyMessage: t("pipeline.clean.detail.errorsEmpty"),
                    allowLocaleEdit: true,
                  })
                }
              />
              <PipelineStatLink
                label={t("pipeline.clean.statusFields.warnings")}
                count={processStatus.warningCount ?? validationSummary?.totals.warningCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: t("pipeline.clean.detail.warningsTitle"),
                    items: validationDetailItems(validationSummary?.warnings),
                    emptyMessage: t("pipeline.clean.detail.warningsEmpty"),
                    allowLocaleEdit: true,
                  })
                }
              />
              <div>
                <dt>{t("pipeline.clean.statusFields.updatedAt")}</dt>
                <dd>{processStatus.updatedAt || "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="catalog-dev-pipeline-section">
            <h3>{t("pipeline.clean.stats.heading")}</h3>
            {normalizedDomains.length ? (
              <div className="catalog-dev-pipeline-table-wrap">
                <table className="catalog-dev-pipeline-table">
                  <thead>
                    <tr>
                      <th>{t("pipeline.clean.stats.domain")}</th>
                      <th>{t("pipeline.clean.stats.records")}</th>
                      <th>{t("pipeline.clean.stats.locales")}</th>
                      <th>Stats</th>
                    </tr>
                  </thead>
                  <tbody>
                    {normalizedDomains.map((domain) => (
                      <tr key={domain.domain}>
                        <td>{domainLabel(t, domain.domain)}</td>
                        <td>{domain.recordCount}</td>
                        <td>{domain.localeCount}</td>
                        <td>{formatPipelineStats(domain.stats)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="catalog-dev-muted">{t("pipeline.clean.stats.empty")}</p>
            )}
          </section>

          {validationSummary ? (
            <section className="catalog-dev-pipeline-section">
              <h3>{t("pipeline.clean.validation.heading")}</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>{t("pipeline.clean.validation.result")}</dt>
                  <dd>
                    {t("pipeline.clean.validation.resultValue", {
                      state: validationSummary.state,
                      errors: validationSummary.totals.errorCount,
                      warnings: validationSummary.totals.warningCount,
                    })}
                  </dd>
                </div>
                <div>
                  <dt>{t("pipeline.clean.validation.generatedAt")}</dt>
                  <dd>{validationSummary.generatedAt || "—"}</dd>
                </div>
              </dl>
              <dl className="catalog-dev-pipeline-dl">
                <PipelineStatLink
                  label={t("pipeline.clean.validation.errorsLabel")}
                  count={validationSummary.totals.errorCount}
                  onOpen={() =>
                    openDetail({
                      title: t("pipeline.clean.validation.errorsTitle"),
                      items: validationDetailItems(validationSummary.errors),
                      emptyMessage: t("pipeline.clean.validation.errorsEmpty"),
                      allowLocaleEdit: true,
                    })
                  }
                />
                <PipelineStatLink
                  label={t("pipeline.clean.validation.warningsLabel")}
                  count={validationSummary.totals.warningCount}
                  onOpen={() =>
                    openDetail({
                      title: t("pipeline.clean.validation.warningsTitle"),
                      items: validationDetailItems(validationSummary.warnings),
                      emptyMessage: t("pipeline.clean.validation.warningsEmpty"),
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
            <h2>{t("pipeline.diff.heading")}</h2>
            <p className="catalog-dev-muted">{t("pipeline.diff.description")}</p>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runDiff(true)}
              >
                {t("pipeline.diff.actions.smoke")}
              </button>
              <button
                type="button"
                disabled={pipelineBusy || !selectionValid}
                onClick={() => void runDiff(false)}
              >
                {t("pipeline.diff.actions.full")}
              </button>
              <button
                type="button"
                disabled={isDiffRunning || !hasDiffArtifacts}
                onClick={() => void clearDiff()}
              >
                {t("pipeline.diff.actions.clear")}
              </button>
            </div>
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>{t("pipeline.diff.statusFields.progress")}</dt>
                <dd>
                  {[diffStatus.state, phaseLabel(t, diffStatus.phase)].filter(Boolean).join(" · ") ||
                    "—"}
                </dd>
              </div>
              <div>
                <dt>{t("pipeline.diff.statusFields.gate")}</dt>
                <dd>{diffReport?.importGate || diffStatus.importGate || "—"}</dd>
              </div>
              <div>
                <dt>{t("pipeline.diff.statusFields.scope")}</dt>
                <dd>{formatDomains(t, diffStatus.selectedDomains)}</dd>
              </div>
              <div>
                <dt>{t("pipeline.diff.statusFields.runtime")}</dt>
                <dd>{diffReport?.runtimeDbPath || "data/catalog.db"}</dd>
              </div>
              <div>
                <dt>{t("pipeline.diff.statusFields.candidate")}</dt>
                <dd>{diffReport?.candidateDbPath || "data/stage/catalog.db"}</dd>
              </div>
              <PipelineStatLink
                label={t("pipeline.diff.statusFields.errors")}
                count={diffStatus.errorCount ?? diffReport?.totals.errorCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: t("pipeline.diff.detail.errorsTitle"),
                    diffChanges: collectDiffChangesBySeverity(diffReport, "error"),
                    items: [],
                    emptyMessage: t("pipeline.diff.detail.errorsEmpty"),
                    allowLocaleEdit: true,
                    hint: t("pipeline.diff.detail.errorsHint"),
                  })
                }
              />
              <PipelineStatLink
                label={t("pipeline.diff.statusFields.warnings")}
                count={diffStatus.warningCount ?? diffReport?.totals.warningCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: t("pipeline.diff.detail.warningsTitle"),
                    diffChanges: collectDiffChangesBySeverity(diffReport, "warning"),
                    items: [],
                    emptyMessage: t("pipeline.diff.detail.warningsEmpty"),
                    allowLocaleEdit: true,
                    hint: t("pipeline.diff.detail.warningsHint"),
                  })
                }
              />
              <PipelineStatLink
                label={t("pipeline.diff.statusFields.info")}
                count={diffStatus.infoCount ?? diffReport?.totals.infoCount ?? 0}
                onOpen={() =>
                  openDetail({
                    title: t("pipeline.diff.detail.infoTitle"),
                    diffChanges: collectDiffChangesBySeverity(diffReport, "info"),
                    items: [],
                    emptyMessage: t("pipeline.diff.detail.infoEmpty"),
                  })
                }
              />
              <div>
                <dt>{t("pipeline.diff.statusFields.message")}</dt>
                <dd>{diffStatus.message || "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="catalog-dev-pipeline-section">
            <h3>{t("pipeline.diff.stats.heading")}</h3>
            {diffDomainRows.length ? (
              <div className="catalog-dev-pipeline-table-wrap">
                <table className="catalog-dev-pipeline-table">
                  <thead>
                    <tr>
                      <th>{t("pipeline.diff.stats.domain")}</th>
                      <th>{t("pipeline.diff.stats.locales")}</th>
                      <th>{t("pipeline.diff.stats.added")}</th>
                      <th>{t("pipeline.diff.stats.removed")}</th>
                      <th>{t("pipeline.diff.stats.changed")}</th>
                      <th>{t("pipeline.diff.stats.possibleRename")}</th>
                      <th>{t("pipeline.diff.stats.warnings")}</th>
                      <th>{t("pipeline.diff.stats.errors")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diffDomainRows.map(([domain, domainReport]) => (
                      <tr key={domain}>
                        <td>{domainLabel(t, domain)}</td>
                        <td>
                          {diffReport?.localeCount ?? diffReport?.selectedLocales?.length ?? "—"}
                        </td>
                        <td>{domainReport.summary.added}</td>
                        <td>{domainReport.summary.removed}</td>
                        <td>{domainReport.summary.changed}</td>
                        <td>{domainReport.summary.possibleRename}</td>
                        <td>{domainReport.summary.warningCount}</td>
                        <td>{domainReport.summary.errorCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="catalog-dev-muted">{t("pipeline.diff.stats.empty")}</p>
            )}
          </section>

          {diffReport ? (
            <section className="catalog-dev-pipeline-section">
              <h3>{t("pipeline.diff.summary.heading")}</h3>
              <dl className="catalog-dev-pipeline-dl">
                <div>
                  <dt>{t("pipeline.diff.summary.result")}</dt>
                  <dd>
                    {t("pipeline.diff.summary.resultValue", {
                      gate: diffReport.importGate,
                      state: diffReport.validationState,
                      generatedAt: diffReport.generatedAt,
                    })}
                  </dd>
                </div>
              </dl>
              {diffReport.domains ? (
                <ul className="catalog-dev-pipeline-domains">
                  {Object.entries(diffReport.domains).map(([domain, domainReport]) => (
                    <li key={domain}>
                      <strong>{domainLabel(t, domain)}</strong> ·{" "}
                      {t("pipeline.diff.summary.domainSummary", {
                        added: domainReport.summary.added,
                        removed: domainReport.summary.removed,
                        changed: domainReport.summary.changed,
                      })}
                      {domainReport.summary.warningCount > 0
                        ? t("pipeline.diff.summary.domainSummaryWithWarnings", {
                            warnings: domainReport.summary.warningCount,
                          })
                        : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
              <dl className="catalog-dev-pipeline-dl">
                <PipelineStatLink
                  label={t("pipeline.diff.summary.blockingLabel")}
                  count={diffReport.blockingIssues?.length ?? 0}
                  onOpen={() =>
                    openDetail({
                      title: t("pipeline.diff.summary.blockingTitle"),
                      items: diffDetailItems(diffReport.blockingIssues),
                      emptyMessage: t("pipeline.diff.summary.blockingEmpty"),
                      allowLocaleEdit: true,
                      hint: t("pipeline.diff.summary.blockingHint"),
                    })
                  }
                />
                <PipelineStatLink
                  label={t("pipeline.diff.summary.allChangesLabel")}
                  count={diffReport.changes?.length ?? 0}
                  onOpen={() =>
                    openDetail({
                      title: t("pipeline.diff.summary.allChangesTitle"),
                      items: diffDetailItems(diffReport.changes),
                      emptyMessage: t("pipeline.diff.summary.allChangesEmpty"),
                      allowLocaleEdit: true,
                      hint: t("pipeline.diff.summary.allChangesHint"),
                    })
                  }
                />
              </dl>
            </section>
          ) : null}
        </>
      ) : null}

      {activeTab === "generate" ? (
        <>
          <section className="catalog-dev-pipeline-section">
            <h2>{t("pipeline.generate.heading")}</h2>
            <p className="catalog-dev-muted">{t("pipeline.generate.description")}</p>
            <label className="catalog-dev-pipeline-checkbox">
              <input
                type="checkbox"
                checked={forceImport}
                disabled={pipelineBusy}
                onChange={(event) => setForceImport(event.target.checked)}
              />
              {t("pipeline.generate.forceLabel")}
            </label>
            <div className="catalog-dev-pipeline-actions">
              <button
                type="button"
                disabled={
                  pipelineBusy ||
                  !selectionValid
                }
                onClick={() =>
                  void runImport(true, {
                    confirmWarnings: importNeedsWarningConfirm,
                    force: forceImport,
                  })
                }
              >
                {t("pipeline.generate.actions.smoke")}
              </button>
              <button
                type="button"
                disabled={
                  pipelineBusy ||
                  !selectionValid
                }
                onClick={() =>
                  void runImport(false, {
                    confirmWarnings: importNeedsWarningConfirm,
                    force: forceImport,
                  })
                }
              >
                {t("pipeline.generate.actions.full")}
              </button>
              <button
                type="button"
                disabled={isImportRunning || !hasImportArtifacts}
                onClick={() => void clearImport()}
              >
                {t("pipeline.generate.actions.clear")}
              </button>
            </div>
            {importNeedsWarningConfirm && !forceImport ? (
              <p className="catalog-dev-muted">
                {t("pipeline.generate.warningConfirm", { count: diffWarningCount })}
              </p>
            ) : null}
            {forceImport ? (
              <p className="catalog-dev-muted catalog-dev-warning">
                {t("pipeline.generate.forceWarning")}
              </p>
            ) : null}
            <dl className="catalog-dev-pipeline-dl">
              <div>
                <dt>{t("pipeline.generate.statusFields.progress")}</dt>
                <dd>
                  {[importStatus.state, phaseLabel(t, importStatus.phase)]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </dd>
              </div>
              <div>
                <dt>{t("pipeline.generate.statusFields.gate")}</dt>
                <dd>{importStatus.importGate || diffReport?.importGate || "—"}</dd>
              </div>
              <div>
                <dt>{t("pipeline.generate.statusFields.scope")}</dt>
                <dd>{formatDomains(t, importStatus.selectedDomains)}</dd>
              </div>
              <div>
                <dt>{t("pipeline.generate.statusFields.message")}</dt>
                <dd>{importStatus.message || "—"}</dd>
              </div>
            </dl>
          </section>

          <section className="catalog-dev-pipeline-section">
            <h3>{t("pipeline.generate.stats.heading")}</h3>
            {importDomainRows.length ? (
              <div className="catalog-dev-pipeline-table-wrap">
                <table className="catalog-dev-pipeline-table">
                  <thead>
                    <tr>
                      <th>{t("pipeline.generate.stats.domain")}</th>
                      <th>{t("pipeline.generate.stats.locales")}</th>
                      <th>Resources</th>
                      <th>Rows</th>
                      <th>Total rows</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importDomainRows.map((domain) => (
                      <tr key={domain.domain}>
                        <td>{domainLabel(t, domain.domain)}</td>
                        <td>
                          {importReport?.localeCount ?? importReport?.selectedLocales?.length ?? "—"}
                        </td>
                        <td>{formatCompactList(domain.resources)}</td>
                        <td>{domain.rowCounts.length ? domain.rowCounts.join(", ") : "—"}</td>
                        <td>{sumNumbers(domain.rowCounts)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="catalog-dev-muted">{t("pipeline.generate.stats.empty")}</p>
            )}
          </section>
        </>
      ) : null}

      {activeTab === "edit" ? (
        <section className="catalog-dev-pipeline-section">
          <h2>{t("pipeline.edit.heading")}</h2>
          <p className="catalog-dev-muted">{t("pipeline.edit.description")}</p>
          <CatalogBrowser
            source="candidate"
            domain={editBrowseDomain}
            locale={locale}
            onDomainChange={setEditBrowseDomain}
            embedded
          />
        </section>
      ) : null}

      {activeTab === "publish" ? (
        <section className="catalog-dev-pipeline-section">
          <h2>{t("pipeline.publish.heading")}</h2>
          <p className="catalog-dev-muted">{t("pipeline.publish.description")}</p>
          <div className="catalog-dev-pipeline-actions">
            <button type="button" disabled={pipelineBusy} onClick={() => void runPublish()}>
              {t("pipeline.publish.action")}
            </button>
          </div>
          <dl className="catalog-dev-pipeline-dl">
            <div>
              <dt>{t("pipeline.publish.statusFields.progress")}</dt>
              <dd>
                {[importStatus.state, phaseLabel(t, importStatus.phase)]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </dd>
            </div>
            <div>
              <dt>{t("pipeline.publish.statusFields.runtime")}</dt>
              <dd>{importReport?.publishRuntimePath || "data/catalog.db"}</dd>
            </div>
            <div>
              <dt>{t("pipeline.publish.statusFields.candidate")}</dt>
              <dd>{importReport?.publishCandidatePath || "data/stage/catalog.db"}</dd>
            </div>
            <div>
              <dt>{t("pipeline.publish.statusFields.backup")}</dt>
              <dd>{importReport?.publishBackupPath || "data/stage/catalog.db.backup"}</dd>
            </div>
            <div>
              <dt>{t("pipeline.publish.statusFields.message")}</dt>
              <dd>{importStatus.message || "—"}</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {activeTab === "fetch" ? (
        <InventoryList
          title={t("pipeline.fetch.stagingHeading")}
          emptyMessage={t("pipeline.fetch.stagingEmpty")}
          items={domains.map((domain) => ({
            domain: domain.domain,
            summaryLabel: domain.summaryLabel,
            samplePaths: domain.samplePaths,
          }))}
        />
      ) : null}

      {activeTab === "clean" ? (
        <InventoryList
          title={t("pipeline.clean.normalizedHeading")}
          emptyMessage={t("pipeline.clean.normalizedEmpty")}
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

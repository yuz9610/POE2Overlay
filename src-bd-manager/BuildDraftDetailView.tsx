import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  convertBuildDraft,
  publishConvertedBuild,
} from "../src/api/tauri";
import type { BuildDraftConversionResult, BuildInfo } from "../src/types";
import { prepareBuildForSaveWithCatalog } from "../src/utils/buildSchema";
import { initializeEmptyStageTransitions } from "../src/utils/stageSkillTransition";
import { appLog } from "../src/shared/appLog";
import {
  BuildExtraHintsSection,
  BuildMetadataForm,
  BuildStagesSection,
} from "./BuildDetailForms";
import {
  BuildDraftMetadataForm,
  BuildDraftStagesSection,
} from "./BuildDraftDetailForms";
import {
  useAreasCatalog,
  useGearCatalog,
  useGemCatalog,
} from "./useBdCatalog";
import { useBuildDraftEditor } from "./useBuildDraftEditor";
import { ConversionDiagnosticsProvider } from "./ConversionDiagnosticsContext";
import { ConversionIssueSummary } from "./ConversionIssueSummary";
import { CatalogLoadWarning } from "./CatalogLoadWarning";
import { countOpenConversionIssues } from "./conversionDiagnostics";

interface BuildDraftDetailViewProps {
  fileName: string;
  onBack: () => void;
  onSaved?: () => void;
}

export default function BuildDraftDetailView({
  fileName,
  onBack,
  onSaved,
}: BuildDraftDetailViewProps) {
  const { t } = useTranslation();
  const editor = useBuildDraftEditor(fileName);
  const areasCatalog = useAreasCatalog();
  const gearCatalog = useGearCatalog();
  const gemCatalog = useGemCatalog();
  const [conversion, setConversion] =
    useState<BuildDraftConversionResult | null>(null);
  const [candidate, setCandidate] = useState<BuildInfo | null>(null);
  const [conversionBusy, setConversionBusy] = useState(false);
  const [conversionError, setConversionError] = useState<string | null>(null);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSuccess, setPublishSuccess] = useState<string | null>(null);
  const [showDraftSource, setShowDraftSource] = useState(false);
  const autoConvertAttemptedRef = useRef(false);
  const candidateTransitionInitRef = useRef<string | null>(null);

  const areasIndex =
    areasCatalog.status === "ready" ? areasCatalog.data : null;
  const gearCatalogData =
    gearCatalog.status === "ready" ? gearCatalog.data : null;
  const gemIndex = gemCatalog.status === "ready" ? gemCatalog.data : null;

  useEffect(() => {
    autoConvertAttemptedRef.current = false;
    candidateTransitionInitRef.current = null;
    setConversion(null);
    setCandidate(null);
    setConversionError(null);
    setPublishError(null);
    setPublishSuccess(null);
    setShowDraftSource(false);
  }, [fileName]);

  useEffect(() => {
    if (!candidate || !gemIndex) {
      return;
    }
    const initKey = `${fileName}:${candidate.id}`;
    if (candidateTransitionInitRef.current === initKey) {
      return;
    }
    candidateTransitionInitRef.current = initKey;
    const next = initializeEmptyStageTransitions(candidate, gemIndex);
    if (next !== candidate) {
      setCandidate(next);
    }
  }, [candidate, fileName, gemIndex]);

  const runConvert = useCallback(async () => {
    setConversionBusy(true);
    setConversionError(null);
    setPublishError(null);
    setPublishSuccess(null);
    appLog.info("bd-ui-editor", "draft.convert.start", { file: fileName });
    try {
      const result = await convertBuildDraft(fileName);
      setConversion(result);
      setCandidate(result.candidate);
      appLog.info("bd-ui-editor", "draft.convert.result", {
        file: fileName,
        outputFile: result.outputFile,
        openIssues: countOpenConversionIssues(result.diagnostics),
        ...result.summary,
      });
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setConversionError(message);
      appLog.warn("bd-ui-editor", "draft.convert.failed", {
        file: fileName,
        error: message,
      });
      return false;
    } finally {
      setConversionBusy(false);
    }
  }, [fileName]);

  useEffect(() => {
    if (editor.phase !== "ready" || !editor.draft || conversionBusy) {
      return;
    }
    if (candidate && conversion) {
      return;
    }
    if (autoConvertAttemptedRef.current) {
      return;
    }
    autoConvertAttemptedRef.current = true;
    void runConvert();
  }, [editor.phase, editor.draft, candidate, conversion, conversionBusy, runConvert]);

  const handleSave = async () => {
    const saved = await editor.save();
    if (saved && onSaved) {
      onSaved();
    }
  };

  const handleReconvert = () => {
    autoConvertAttemptedRef.current = true;
    setConversion(null);
    setCandidate(null);
    void runConvert();
  };

  const handlePublish = async () => {
    if (!candidate || !conversion) {
      return;
    }
    setPublishBusy(true);
    setPublishError(null);
    setPublishSuccess(null);
    try {
      if (!gemIndex) {
        throw new Error(t("skills.transitionRequiresCatalog"));
      }
      const payload = prepareBuildForSaveWithCatalog(candidate, {
        gemIndex,
      });
      const result = await publishConvertedBuild(conversion.outputFile, payload);
      setCandidate(payload);
      setPublishSuccess(
        t("draftConversion.publishSuccess", { path: result.savedPath }),
      );
      appLog.info("bd-ui-editor", "draft.publish.ok", {
        file: fileName,
        outputFile: result.fileName,
      });
      onSaved?.();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setPublishError(message);
      appLog.warn("bd-ui-editor", "draft.publish.blocked", {
        file: fileName,
        error: message,
      });
    } finally {
      setPublishBusy(false);
    }
  };

  const candidateEditor = candidate && conversion && (
    <ConversionDiagnosticsProvider diagnostics={conversion.diagnostics}>
      <ConversionIssueSummary diagnostics={conversion.diagnostics} />
      {publishError && <p className="bd-manager-error">{publishError}</p>}
      {publishSuccess && <p className="bd-save-success">{publishSuccess}</p>}
      <CatalogLoadWarning
        areas={areasCatalog}
        gear={gearCatalog}
        gems={gemCatalog}
      />
      <datalist id="bd-area-name-list">
        {areasIndex
          ? [...areasIndex.byName.keys()]
              .sort((left, right) => left.localeCompare(right))
              .map((name) => <option key={name} value={name} />)
          : null}
      </datalist>
      <BuildMetadataForm draft={candidate} onChange={setCandidate} />
      <BuildStagesSection
        draft={candidate}
        gemIndex={gemIndex}
        gearCatalog={gearCatalogData}
        onChange={setCandidate}
      />
      <BuildExtraHintsSection
        draft={candidate}
        areasIndex={areasIndex}
        onChange={setCandidate}
      />
    </ConversionDiagnosticsProvider>
  );

  const showCandidateEditor = Boolean(candidate && conversion);
  const showConvertSpinner =
    conversionBusy || (editor.phase === "ready" && !showCandidateEditor);

  return (
    <section className="bd-detail-view">
      <div className="bd-detail-toolbar">
        <button type="button" className="bd-btn-secondary" onClick={onBack}>
          {t("detail.backToList")}
        </button>
        <div className="bd-detail-toolbar-meta">
          <code>{fileName}</code>
          <span className="bd-build-badge bd-build-badge--draft">
            {t("list.badge.draft")}
          </span>
          {editor.phase === "loading" && (
            <span className="bd-build-badge bd-build-badge--loading">
              {t("state.detailLoading")}
            </span>
          )}
          {showConvertSpinner && (
            <span className="bd-build-badge bd-build-badge--loading">
              {t("draftConversion.convertingOnLoad")}
            </span>
          )}
          {editor.phase === "saving" && (
            <span className="bd-build-badge bd-build-badge--loading">
              {t("state.saveInProgress")}
            </span>
          )}
          {editor.isDirty && editor.phase === "ready" && (
            <span className="bd-build-badge bd-build-badge--loading">
              {t("state.unsavedChanges")}
            </span>
          )}
        </div>
        <button
          type="button"
          className="bd-btn-secondary"
          disabled={
            !editor.isDirty ||
            editor.phase === "loading" ||
            editor.phase === "saving" ||
            editor.phase === "loadFailed" ||
            conversionBusy
          }
          onClick={() => void handleSave()}
        >
          {t("detail.saveButton")}
        </button>
        <button
          type="button"
          className="bd-btn-secondary"
          disabled={
            conversionBusy ||
            editor.phase === "loading" ||
            editor.phase === "saving" ||
            editor.phase === "loadFailed"
          }
          onClick={handleReconvert}
        >
          {conversionBusy
            ? t("draftConversion.converting")
            : t("draftConversion.reconvertButton")}
        </button>
        {showCandidateEditor && (
          <button
            type="button"
            className="bd-btn-primary"
            disabled={publishBusy}
            onClick={() => void handlePublish()}
          >
            {publishBusy
              ? t("draftConversion.publishing")
              : t("draftConversion.publishButton")}
          </button>
        )}
      </div>

      {editor.diskUpdated && (
        <div className="bd-disk-updated">
          <p>{t("state.diskUpdated")}</p>
          <div className="bd-disk-updated-actions">
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={() => void editor.reloadFromDisk()}
            >
              {t("detail.reload")}
            </button>
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={editor.dismissDiskUpdated}
            >
              {t("detail.keepEdits")}
            </button>
          </div>
        </div>
      )}

      {editor.phase === "loadFailed" && (
        <div className="bd-detail-load-failed">
          <p className="bd-manager-error">{t("state.detailLoadFailed")}</p>
          {editor.loadError && (
            <p className="bd-manager-error">{editor.loadError}</p>
          )}
        </div>
      )}

      {editor.saveError && (
        <p className="bd-manager-error">{editor.saveError}</p>
      )}
      {editor.saveSuccess && (
        <p className="bd-save-success">{t("state.saveSuccess")}</p>
      )}

      {conversionError && (
        <p className="bd-manager-error">{conversionError}</p>
      )}

      {showConvertSpinner && !conversionError && (
        <p className="bd-build-badge bd-build-badge--loading bd-convert-loading">
          {t("draftConversion.convertingOnLoad")}
        </p>
      )}

      {showCandidateEditor ? (
        <div className="bd-detail-main">
          {candidateEditor}
          <div className="bd-draft-source-toggle">
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={() => setShowDraftSource((value) => !value)}
            >
              {showDraftSource
                ? t("draftConversion.hideDraftSource")
                : t("draftConversion.showDraftSource")}
            </button>
          </div>
          {showDraftSource && editor.draft && editor.phase !== "loadFailed" && (
            <div className="bd-draft-source-panel">
              <BuildDraftMetadataForm
                draft={editor.draft}
                onChange={editor.setDraft}
              />
              <BuildDraftStagesSection
                draft={editor.draft}
                onChange={editor.setDraft}
              />
            </div>
          )}
        </div>
      ) : (
        !showConvertSpinner &&
        conversionError &&
        editor.draft &&
        editor.phase !== "loadFailed" && (
          <div className="bd-draft-source-panel">
            <p className="bd-catalog-warning">{t("draftConversion.fallbackDraftEditor")}</p>
            <BuildDraftMetadataForm
              draft={editor.draft}
              onChange={editor.setDraft}
            />
            <BuildDraftStagesSection
              draft={editor.draft}
              onChange={editor.setDraft}
            />
          </div>
        )
      )}
    </section>
  );
}

import { useTranslation } from "react-i18next";
import { useState } from "react";
import {
  convertBuildDraft,
  publishConvertedBuild,
} from "../src/api/tauri";
import type {
  BuildDraftConversionDiagnostic,
  BuildDraftConversionResult,
  BuildInfo,
} from "../src/types";
import { prepareBuildForSave } from "../src/utils/buildSchema";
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

  const areasIndex =
    areasCatalog.status === "ready" ? areasCatalog.data : null;
  const gearCatalogData =
    gearCatalog.status === "ready" ? gearCatalog.data : null;
  const gemIndex = gemCatalog.status === "ready" ? gemCatalog.data : null;

  const handleSave = async () => {
    const saved = await editor.save();
    if (saved && onSaved) {
      onSaved();
    }
  };

  const handleConvert = async () => {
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
        ...result.summary,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setConversionError(message);
      appLog.warn("bd-ui-editor", "draft.convert.failed", {
        file: fileName,
        error: message,
      });
    } finally {
      setConversionBusy(false);
    }
  };

  const handlePublish = async () => {
    if (!candidate || !conversion) {
      return;
    }
    setPublishBusy(true);
    setPublishError(null);
    setPublishSuccess(null);
    try {
      const payload = prepareBuildForSave(candidate);
      const result = await publishConvertedBuild(conversion.outputFile, payload);
      setCandidate(payload);
      setPublishSuccess(t("draftConversion.publishSuccess", { path: result.savedPath }));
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
          className="bd-btn-primary"
          disabled={
            !editor.isDirty ||
            editor.phase === "loading" ||
            editor.phase === "saving" ||
            editor.phase === "loadFailed"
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
          onClick={() => void handleConvert()}
        >
          {conversionBusy
            ? t("draftConversion.converting")
            : t("draftConversion.convertButton")}
        </button>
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
          {editor.loadError && <p className="bd-manager-error">{editor.loadError}</p>}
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

      {conversion && (
        <DraftConversionPanel
          conversion={conversion}
          publishBusy={publishBusy}
          publishError={publishError}
          publishSuccess={publishSuccess}
          onPublish={() => void handlePublish()}
        />
      )}

      {editor.draft && editor.phase !== "loadFailed" && (
        <>
          <BuildDraftMetadataForm
            draft={editor.draft}
            onChange={editor.setDraft}
          />
          <BuildDraftStagesSection
            draft={editor.draft}
            onChange={editor.setDraft}
          />
        </>
      )}

      {candidate && conversion && (
        <div className="bd-detail-main bd-converted-build-editor">
          <h2 className="bd-detail-section-title">
            {t("draftConversion.candidateTitle")}
          </h2>
          {(areasCatalog.status === "error" ||
            gearCatalog.status === "error" ||
            gemCatalog.status === "error") && (
            <p className="bd-catalog-warning">
              {t("detail.catalogPartialFailure")}
            </p>
          )}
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
        </div>
      )}
    </section>
  );
}

function DraftConversionPanel({
  conversion,
  publishBusy,
  publishError,
  publishSuccess,
  onPublish,
}: {
  conversion: BuildDraftConversionResult;
  publishBusy: boolean;
  publishError: string | null;
  publishSuccess: string | null;
  onPublish: () => void;
}) {
  const { t } = useTranslation();
  const unresolved = conversion.diagnostics.filter(
    (item) => item.status !== "matched",
  );
  return (
    <section className="bd-conversion-panel" aria-live="polite">
      <div className="bd-conversion-panel-header">
        <h2>{t("draftConversion.summaryTitle")}</h2>
        <button
          type="button"
          className="bd-btn-primary"
          disabled={publishBusy}
          onClick={onPublish}
        >
          {publishBusy
            ? t("draftConversion.publishing")
            : t("draftConversion.publishButton")}
        </button>
      </div>
      <div className="bd-conversion-stats">
        <span>
          {t("draftConversion.matched", {
            matched: conversion.summary.matched,
          })}
        </span>
        <span>
          {t("draftConversion.lowConfidence", {
            lowConfidence: conversion.summary.lowConfidence,
          })}
        </span>
        <span>
          {t("draftConversion.unmatched", {
            unmatched: conversion.summary.unmatched,
          })}
        </span>
      </div>
      {publishError && <p className="bd-manager-error">{publishError}</p>}
      {publishSuccess && <p className="bd-save-success">{publishSuccess}</p>}
      {unresolved.length > 0 && (
        <div className="bd-conversion-issues">
          {unresolved.slice(0, 24).map((item) => (
            <DraftConversionIssue key={`${item.path}-${item.input}`} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

function DraftConversionIssue({
  item,
}: {
  item: BuildDraftConversionDiagnostic;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`bd-conversion-issue bd-conversion-issue--${item.status}`}
    >
      <strong>{t(`draftConversion.status.${item.status}`)}</strong>
      <code>{item.path}</code>
      <span>{item.input}</span>
      {item.matchedRef && <span>{item.matchedRef}</span>}
    </div>
  );
}

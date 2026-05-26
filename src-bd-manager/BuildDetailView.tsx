import { useTranslation } from "react-i18next";
import {
  BuildExtraHintsSection,
  BuildMetadataForm,
  BuildStagesSection,
} from "./BuildDetailForms";
import {
  useAreasCatalog,
  useGearCatalog,
  useGemCatalog,
} from "./useBdCatalog";
import { useBuildEditor } from "./useBuildEditor";

interface BuildDetailViewProps {
  fileName: string;
  onBack: () => void;
  onSaved?: () => void;
}

export default function BuildDetailView({
  fileName,
  onBack,
  onSaved,
}: BuildDetailViewProps) {
  const { t } = useTranslation();
  const editor = useBuildEditor(fileName);
  const areasCatalog = useAreasCatalog();
  const gearCatalog = useGearCatalog();
  const gemCatalog = useGemCatalog();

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

  const canEdit =
    editor.draft && editor.phase !== "loadFailed" && editor.phase !== "loading";

  return (
    <section className="bd-detail-view">
      <div className="bd-detail-toolbar">
        <button type="button" className="bd-btn-secondary" onClick={onBack}>
          {t("detail.backToList")}
        </button>
        <div className="bd-detail-toolbar-meta">
          <code>{fileName}</code>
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
      </div>

      {editor.diskUpdated && (
        <div className="bd-disk-updated" role="status">
          <p>
            <strong>{t("state.diskUpdated")}</strong>
            {t("detail.diskUpdatedDetail")}
          </p>
          <div className="bd-disk-updated-actions">
            <button
              type="button"
              className="bd-btn-primary"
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
          <h2>{t("state.detailLoadFailed")}</h2>
          <p className="bd-manager-error">
            {editor.loadError ?? t("detail.loadFailed")}
          </p>
          <p className="bd-detail-load-failed-hint">
            {t("detail.loadFailedHint", { file: fileName })}
          </p>
          <button type="button" className="bd-btn-secondary" onClick={onBack}>
            {t("detail.backToList")}
          </button>
        </div>
      )}

      {editor.phase === "loading" && (
        <div className="bd-detail-loading" role="status">
          <p>{t("state.detailLoading")}</p>
          {(areasCatalog.status === "loading" ||
            gearCatalog.status === "loading" ||
            gemCatalog.status === "loading") && (
            <p className="bd-detail-loading-hint">
              {t("detail.catalogLoadingHint")}
            </p>
          )}
        </div>
      )}

      {editor.saveError && (
        <div className="bd-save-failed">
          <p className="bd-manager-error">
            {t("detail.saveFailedDetail", {
              label: t("state.saveFailed"),
              error: editor.saveError,
            })}
          </p>
          <button
            type="button"
            className="bd-btn-secondary"
            onClick={() => void handleSave()}
            disabled={editor.phase === "saving"}
          >
            {t("detail.retry")}
          </button>
        </div>
      )}

      {editor.saveSuccess && (
        <p className="bd-save-success">{t("state.saveSuccess")}</p>
      )}

      {(areasCatalog.status === "error" ||
        gearCatalog.status === "error" ||
        gemCatalog.status === "error") && (
        <p className="bd-catalog-warning">
          {t("detail.catalogPartialFailure")}
        </p>
      )}

      {canEdit && editor.draft && (
        <>
          <datalist id="bd-area-name-list">
            {areasIndex
              ? [...areasIndex.byName.keys()]
                  .sort((left, right) => left.localeCompare(right))
                  .map((name) => <option key={name} value={name} />)
              : null}
          </datalist>
          <div className="bd-detail-main">
            <BuildMetadataForm draft={editor.draft} onChange={editor.setDraft} />
            <BuildStagesSection
              draft={editor.draft}
              gemIndex={gemIndex}
              gearCatalog={gearCatalogData}
              onChange={editor.setDraft}
            />
            <BuildExtraHintsSection
              draft={editor.draft}
              areasIndex={areasIndex}
              onChange={editor.setDraft}
            />
          </div>
        </>
      )}
    </section>
  );
}

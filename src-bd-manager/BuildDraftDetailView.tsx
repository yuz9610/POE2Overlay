import { useTranslation } from "react-i18next";
import {
  BuildDraftMetadataForm,
  BuildDraftStagesSection,
} from "./BuildDraftDetailForms";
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

  const handleSave = async () => {
    const saved = await editor.save();
    if (saved && onSaved) {
      onSaved();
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
    </section>
  );
}

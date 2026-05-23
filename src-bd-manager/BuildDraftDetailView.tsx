import { BUILD_STATE_LABELS } from "./buildStateLabels";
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
          ← 返回列表
        </button>
        <div className="bd-detail-toolbar-meta">
          <code>{fileName}</code>
          <span className="bd-build-badge bd-build-badge--draft">Draft</span>
          {editor.phase === "loading" && (
            <span className="bd-build-badge bd-build-badge--loading">
              {BUILD_STATE_LABELS.detailLoading}
            </span>
          )}
          {editor.phase === "saving" && (
            <span className="bd-build-badge bd-build-badge--loading">
              {BUILD_STATE_LABELS.saveInProgress}
            </span>
          )}
          {editor.isDirty && editor.phase === "ready" && (
            <span className="bd-build-badge bd-build-badge--loading">
              {BUILD_STATE_LABELS.unsavedChanges}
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
          儲存
        </button>
      </div>

      {editor.diskUpdated && (
        <div className="bd-disk-updated">
          <p>{BUILD_STATE_LABELS.diskUpdated}</p>
          <div className="bd-disk-updated-actions">
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={() => void editor.reloadFromDisk()}
            >
              重新載入
            </button>
            <button
              type="button"
              className="bd-btn-secondary"
              onClick={editor.dismissDiskUpdated}
            >
              保留編輯
            </button>
          </div>
        </div>
      )}

      {editor.phase === "loadFailed" && (
        <div className="bd-detail-load-failed">
          <p className="bd-manager-error">{BUILD_STATE_LABELS.detailLoadFailed}</p>
          {editor.loadError && <p className="bd-manager-error">{editor.loadError}</p>}
        </div>
      )}

      {editor.saveError && (
        <p className="bd-manager-error">{editor.saveError}</p>
      )}
      {editor.saveSuccess && (
        <p className="bd-save-success">{BUILD_STATE_LABELS.saveSuccess}</p>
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

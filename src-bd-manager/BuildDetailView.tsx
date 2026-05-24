import {
  BuildExtraHintsSection,
  BuildMetadataForm,
  BuildStagesSection,
} from "./BuildDetailForms";
import { BUILD_STATE_LABELS } from "./buildStateLabels";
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
  const editor = useBuildEditor(fileName);
  const areasCatalog = useAreasCatalog();
  const gearCatalog = useGearCatalog();
  const gemCatalog = useGemCatalog();

  const areasByName =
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
          ← 返回列表
        </button>
        <div className="bd-detail-toolbar-meta">
          <code>{fileName}</code>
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
        <div className="bd-disk-updated" role="status">
          <p>
            <strong>{BUILD_STATE_LABELS.diskUpdated}</strong>
            ：此檔案在磁碟上已有新版本。若重新載入，未儲存的編輯將會遺失。
          </p>
          <div className="bd-disk-updated-actions">
            <button
              type="button"
              className="bd-btn-primary"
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
          <h2>{BUILD_STATE_LABELS.detailLoadFailed}</h2>
          <p className="bd-manager-error">
            {editor.loadError ?? "無法讀取 build JSON。"}
          </p>
          <p className="bd-detail-load-failed-hint">
            請確認 <code>{fileName}</code> 是否為有效的 build JSON，或返回列表查看其他
            build。
          </p>
          <button type="button" className="bd-btn-secondary" onClick={onBack}>
            ← 返回列表
          </button>
        </div>
      )}

      {editor.phase === "loading" && (
        <div className="bd-detail-loading" role="status">
          <p>{BUILD_STATE_LABELS.detailLoading}</p>
          {(areasCatalog.status === "loading" ||
            gearCatalog.status === "loading" ||
            gemCatalog.status === "loading") && (
            <p className="bd-detail-loading-hint">
              首次啟動或 catalog.db 重建時，載入技能／裝備 catalog 可能需要約 30–60
              秒，請稍候…
            </p>
          )}
        </div>
      )}

      {editor.saveError && (
        <div className="bd-save-failed">
          <p className="bd-manager-error">
            {BUILD_STATE_LABELS.saveFailed}：{editor.saveError}
          </p>
          <button
            type="button"
            className="bd-btn-secondary"
            onClick={() => void handleSave()}
            disabled={editor.phase === "saving"}
          >
            重試
          </button>
        </div>
      )}

      {editor.saveSuccess && (
        <p className="bd-save-success">{BUILD_STATE_LABELS.saveSuccess}</p>
      )}

      {(areasCatalog.status === "error" ||
        gearCatalog.status === "error" ||
        gemCatalog.status === "error") && (
        <p className="bd-catalog-warning">
          部分 catalog 資料載入失敗，自動完成與校驗功能可能受限。
        </p>
      )}

      {canEdit && editor.draft && (
        <>
          <datalist id="bd-area-name-list">
            {areasByName
              ? [...areasByName.keys()]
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
              areasByName={areasByName}
              onChange={editor.setDraft}
            />
          </div>
        </>
      )}
    </section>
  );
}

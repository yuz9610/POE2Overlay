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

  return (
    <section className="bd-detail-view">
      <div className="bd-detail-toolbar">
        <button type="button" className="bd-btn-secondary" onClick={onBack}>
          ← 返回列表
        </button>
        <div className="bd-detail-toolbar-meta">
          <code>{fileName}</code>
          {editor.phase === "loading" && (
            <span className="bd-build-badge bd-build-badge--loading">載入中…</span>
          )}
          {editor.phase === "saving" && (
            <span className="bd-build-badge bd-build-badge--loading">儲存中…</span>
          )}
          {editor.isDirty && editor.phase === "ready" && (
            <span className="bd-build-badge bd-build-badge--loading">未儲存變更</span>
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

      {editor.loadError && (
        <p className="bd-manager-error">{editor.loadError}</p>
      )}
      {editor.saveError && (
        <p className="bd-manager-error">儲存失敗：{editor.saveError}</p>
      )}
      {editor.saveSuccess && (
        <p className="bd-save-success">已儲存至磁碟。</p>
      )}

      {(areasCatalog.status === "error" ||
        gearCatalog.status === "error" ||
        gemCatalog.status === "error") && (
        <p className="bd-catalog-warning">
          部分 catalog 資料載入失敗，自動完成與校驗功能可能受限。
        </p>
      )}

      {editor.draft && editor.phase !== "loadFailed" && (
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

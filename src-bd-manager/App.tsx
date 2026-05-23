import { useState, useEffect } from "react";
import BuildDetailView from "./BuildDetailView";
import BuildListView from "./BuildListView";
import { useBuildList } from "./useBuildList";
import { appLog } from "../src/shared/appLog";

type ManagerView = "list" | "detail";

export default function App() {
  useEffect(() => {
    appLog.info("bd-ui-app", "mount");
  }, []);

  const { items, listError, loading, reload } = useBuildList();
  const [view, setView] = useState<ManagerView>("list");
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);

  const openDetail = (fileName: string) => {
    appLog.info("bd-ui-app", "view.detail", { file: fileName });
    setSelectedFileName(fileName);
    setView("detail");
  };

  const backToList = () => {
    appLog.info("bd-ui-app", "view.list");
    setView("list");
    setSelectedFileName(null);
  };

  return (
    <div className="bd-manager-app">
      <header className="bd-manager-header">
        <h1>PoE2 BD Manager</h1>
        <p className="bd-manager-subtitle">
          瀏覽與編輯 <code>data/build/</code> 中的 build JSON。角色使用哪份 BD 請在 Overlay
          設定頁的 Profile 區選擇。
        </p>
      </header>
      <main className="bd-manager-main">
        {view === "list" ? (
          <BuildListView
            items={items}
            listError={listError}
            loading={loading}
            onReload={reload}
            onSelect={openDetail}
          />
        ) : selectedFileName ? (
          <BuildDetailView
            fileName={selectedFileName}
            onBack={backToList}
            onSaved={reload}
          />
        ) : null}
      </main>
    </div>
  );
}

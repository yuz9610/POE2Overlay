import { useState, useEffect } from "react";
import BuildDetailView from "./BuildDetailView";
import BuildDraftDetailView from "./BuildDraftDetailView";
import BuildListView from "./BuildListView";
import {
  useBuildList,
  type BuildListSelection,
} from "./useBuildList";
import { appLog } from "../src/shared/appLog";

type ManagerView = "list" | "detail";

export default function App() {
  useEffect(() => {
    appLog.info("bd-ui-app", "mount");
  }, []);

  const { items, listError, loading, reload } = useBuildList();
  const [view, setView] = useState<ManagerView>("list");
  const [selection, setSelection] = useState<BuildListSelection | null>(null);

  const openDetail = (next: BuildListSelection) => {
    appLog.info("bd-ui-app", "view.detail", {
      file: next.fileName,
      kind: next.kind,
    });
    setSelection(next);
    setView("detail");
  };

  const backToList = () => {
    appLog.info("bd-ui-app", "view.list");
    setView("list");
    setSelection(null);
  };

  return (
    <div className="bd-manager-app">
      <header className="bd-manager-header">
        <h1>PoE2 BD Manager</h1>
        <p className="bd-manager-subtitle">
          瀏覽與編輯 build JSON。**Import** 可匯入 AI draft（draft-1）或 published（v2／v3）。
          Overlay 仍只讀 <code>data/build/</code> 中的 published build。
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
            onImported={openDetail}
          />
        ) : selection?.kind === "draft" ? (
          <BuildDraftDetailView
            fileName={selection.fileName}
            onBack={backToList}
            onSaved={reload}
          />
        ) : selection ? (
          <BuildDetailView
            fileName={selection.fileName}
            onBack={backToList}
            onSaved={reload}
          />
        ) : null}
      </main>
    </div>
  );
}

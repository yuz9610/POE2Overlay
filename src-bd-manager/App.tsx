import BuildListView from "./BuildListView";
import { useBuildList } from "./useBuildList";

export default function App() {
  const { items, listError, loading, reload } = useBuildList();

  return (
    <div className="bd-manager-app">
      <header className="bd-manager-header">
        <h1>PoE2 BD Manager</h1>
        <p className="bd-manager-subtitle">
          瀏覽 <code>data/build/</code> 中的 build JSON。角色使用哪份 BD 請在 Overlay
          設定頁的 Profile 區選擇。
        </p>
      </header>
      <main className="bd-manager-main">
        <BuildListView
          items={items}
          listError={listError}
          loading={loading}
          onReload={reload}
        />
      </main>
    </div>
  );
}

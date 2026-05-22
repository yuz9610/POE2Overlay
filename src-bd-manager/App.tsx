import { useEffect, useState } from "react";
import { listBuildFiles } from "../src/api/tauri";

export default function App() {
  const [buildCount, setBuildCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listBuildFiles()
      .then((files) => {
        setBuildCount(files.length);
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        setError(message);
      });
  }, []);

  return (
    <div className="bd-manager-app">
      <header className="bd-manager-header">
        <h1>PoE2 BD Manager</h1>
        <p className="bd-manager-subtitle">Build JSON 瀏覽與編輯（開發中）</p>
      </header>
      <main className="bd-manager-main">
        {buildCount !== null && (
          <p>
            已連線至共用 <code>data/build/</code>，共 {buildCount} 個 build 檔。
          </p>
        )}
        {error !== null && <p className="bd-manager-error">{error}</p>}
      </main>
    </div>
  );
}

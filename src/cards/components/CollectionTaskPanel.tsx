import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { listCollectionTasks, setCollectionTaskCompleted } from "../../api/tauri";
import type { CharacterInfo, CollectionTaskItem } from "../../types";
import { BuildCardHeader } from "./BuildInfoCard";
import {
  formatCollectionActLabel,
  formatCollectionTaskText,
} from "../../utils/rewardDisplay";

interface Props {
  character: CharacterInfo | null;
  collectionTasksRevision: number;
  collapsed?: boolean;
  onExpand?: () => void;
  expandOn?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
  onTasksChanged: () => void;
  onLayoutChange?: () => void;
  /** 引導示範時僅顯示前 N 筆任務。 */
  maxVisibleTasks?: number;
}

function actSortKey(section: string) {
  const actMatch = /^ACT(\d+)$/i.exec(section.trim());
  return actMatch ? Number(actMatch[1]) : Number.MAX_SAFE_INTEGER;
}

export function CollectionTaskPanel({
  character,
  collectionTasksRevision,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
  onTasksChanged,
  onLayoutChange,
  maxVisibleTasks,
}: Props) {
  const [tasks, setTasks] = useState<CollectionTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setError(null);
    try {
      const items = await listCollectionTasks();
      setTasks(items);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks, character?.name, collectionTasksRevision]);

  const visibleTasks = useMemo(() => {
    if (maxVisibleTasks == null || maxVisibleTasks <= 0) {
      return tasks;
    }
    return tasks.slice(0, maxVisibleTasks);
  }, [maxVisibleTasks, tasks]);

  const groupedTasks = useMemo(() => {
    const groups = new Map<string, CollectionTaskItem[]>();
    for (const task of visibleTasks) {
      const section = task.section.trim() || "其他";
      const list = groups.get(section) ?? [];
      list.push(task);
      groups.set(section, list);
    }
    return [...groups.entries()].sort(
      ([left], [right]) => actSortKey(left) - actSortKey(right),
    );
  }, [visibleTasks]);

  useLayoutEffect(() => {
    onLayoutChange?.();
  }, [loading, groupedTasks, onLayoutChange]);

  const completedCount = visibleTasks.filter((task) => task.completed).length;

  const toggleTask = async (task: CollectionTaskItem) => {
    setSavingId(task.id);
    setError(null);
    try {
      await setCollectionTaskCompleted(task.id, !task.completed);
      setTasks((current) =>
        current.map((item) =>
          item.id === task.id ? { ...item, completed: !item.completed } : item,
        ),
      );
      onTasksChanged();
    } catch (e) {
      setError(String(e));
    } finally {
      setSavingId(null);
    }
  };

  const progressMeta =
    tasks.length > 0 ? `${completedCount}/${tasks.length} 已完成` : undefined;

  const header = (
    <BuildCardHeader
      label="收集"
      headerMeta={
        progressMeta ? (
          <span className="build-card__version">{progressMeta}</span>
        ) : undefined
      }
      expandOn={expandOn}
      onToggleExpand={onToggleExpand}
      onCollapse={onCollapse}
      showActions={!collapsed}
    />
  );

  if (collapsed && onExpand) {
    return (
      <button
        type="button"
        className="build-card build-card--collection build-card--collapsed"
        onClick={onExpand}
      >
        {header}
      </button>
    );
  }

  return (
    <section className="build-card build-card--collection">
      {header}

      {loading && <p className="collection-panel__msg">載入中...</p>}
      {error && <p className="error">{error}</p>}

      {!loading && tasks.length === 0 && (
        <p className="collection-panel__msg">
          尚未配置收集任務。可在 Catalog Dev 的 areas rewards 中加入 priority 為 M（Must）的項目。
        </p>
      )}

      {!loading && groupedTasks.length > 0 && (
        <div className="collection-panel__groups">
          {groupedTasks.map(([section, sectionTasks]) => (
            <section key={section} className="collection-panel__group">
              <h3>{formatCollectionActLabel(section)}：</h3>
              <ul className="collection-panel__list">
                {sectionTasks.map((task) => (
                  <li key={task.id} className="collection-panel__item">
                    <label className="collection-panel__check">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        disabled={savingId === task.id}
                        onChange={() => void toggleTask(task)}
                      />
                      <span
                        className={
                          task.completed
                            ? "collection-panel__text collection-panel__text--done"
                            : "collection-panel__text"
                        }
                      >
                        {formatCollectionTaskText(
                          task.area,
                          task.label,
                          task.text,
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}

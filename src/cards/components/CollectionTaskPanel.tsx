import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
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
  /** Walkthrough trims the task list to the first N entries. */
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
  const { t } = useTranslation();
  const sectionFallback = t("cards.collection.sectionFallback");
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
      const section = task.section.trim() || sectionFallback;
      const list = groups.get(section) ?? [];
      list.push(task);
      groups.set(section, list);
    }
    return [...groups.entries()].sort(
      ([left], [right]) => actSortKey(left) - actSortKey(right),
    );
  }, [visibleTasks, sectionFallback]);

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
    tasks.length > 0
      ? t("cards.collection.progress", {
          completed: completedCount,
          total: tasks.length,
        })
      : undefined;

  const header = (
    <BuildCardHeader
      label={t("cards.collection.label")}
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

      {loading && <p className="collection-panel__msg">{t("cards.collection.loading")}</p>}
      {error && <p className="error">{error}</p>}

      {!loading && tasks.length === 0 && (
        <p className="collection-panel__msg">{t("cards.collection.empty")}</p>
      )}

      {!loading && groupedTasks.length > 0 && (
        <div className="collection-panel__groups">
          {groupedTasks.map(([section, sectionTasks]) => (
            <section key={section} className="collection-panel__group">
              <h3>{formatCollectionActLabel(section, t)}：</h3>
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

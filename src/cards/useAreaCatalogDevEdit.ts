import { useCallback, useEffect, useRef, useState } from "react";
import { saveAreaCatalogDevEdit } from "../api/tauri";
import { appLog } from "../shared/appLog";
import type { AreaEvent, AreaReward } from "../types";
import {
  areaCatalogEditMode,
  buildAreaCatalogEditDraft,
  isAreaCatalogEditEnabled,
  readAreaCatalogEditSessionEnabled,
  writeAreaCatalogEditSessionEnabled,
  type AreaCatalogDevEditDraft,
} from "../utils/areaCatalogDevEdit";

const SAVE_DEBOUNCE_MS = 600;

export type AreaCatalogSaveStatus = "idle" | "saving" | "saved" | "error";

export function useAreaCatalogDevEdit(
  area: AreaEvent,
  devMode: boolean,
  onAreaUpdated: (area: AreaEvent) => void,
) {
  const [editEnabled, setEditEnabledState] = useState(() =>
    readAreaCatalogEditSessionEnabled(),
  );
  const [draft, setDraft] = useState<AreaCatalogDevEditDraft>(() =>
    buildAreaCatalogEditDraft(area),
  );
  const [saveStatus, setSaveStatus] = useState<AreaCatalogSaveStatus>("idle");
  const saveTimerRef = useRef<number | null>(null);
  const draftRef = useRef(draft);
  const areaRef = useRef(area);

  draftRef.current = draft;
  areaRef.current = area;

  const canEdit = devMode && isAreaCatalogEditEnabled(area);

  useEffect(() => {
    setDraft(buildAreaCatalogEditDraft(area));
    setSaveStatus("idle");
  }, [area.area, area.timestamp, area.isTown, area.catalogEditMapName]);

  useEffect(() => {
    if (!devMode && editEnabled) {
      setEditEnabledState(false);
      writeAreaCatalogEditSessionEnabled(false);
    }
  }, [devMode, editEnabled]);

  const setEditEnabled = useCallback((enabled: boolean) => {
    setEditEnabledState(enabled);
    writeAreaCatalogEditSessionEnabled(enabled);
    appLog.debug("overlay-ui-app", "area catalog edit toggle", { enabled });
  }, []);

  const flushSave = useCallback(async () => {
    const currentArea = areaRef.current;
    const currentDraft = draftRef.current;
    if (!isAreaCatalogEditEnabled(currentArea)) {
      return;
    }

    setSaveStatus("saving");
    try {
      const updated = await saveAreaCatalogDevEdit({
        mode: areaCatalogEditMode(currentArea),
        currentArea: currentArea.area,
        previousMap: currentArea.previousMap ?? null,
        hint: currentDraft.hint,
        rewards: currentDraft.rewards.map((reward) => ({
          label: reward.label,
          text: reward.text,
          priority: reward.priority ?? "",
        })),
      });
      onAreaUpdated({
        ...updated,
        areaLevel: currentArea.areaLevel ?? updated.areaLevel,
        timestamp: currentArea.timestamp,
      });
      setSaveStatus("saved");
      appLog.info("overlay-ui-app", "area catalog dev edit saved", {
        area: currentArea.area,
        mode: areaCatalogEditMode(currentArea),
      });
    } catch (error) {
      setSaveStatus("error");
      appLog.error("overlay-ui-app", "area catalog dev edit save failed", {
        area: currentArea.area,
        error: String(error),
      });
    }
  }, [onAreaUpdated]);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSave();
    }, SAVE_DEBOUNCE_MS);
  }, [flushSave]);

  useEffect(
    () => () => {
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
      }
    },
    [],
  );

  const updateHint = useCallback(
    (hint: string) => {
      setDraft((current) => ({ ...current, hint }));
      scheduleSave();
    },
    [scheduleSave],
  );

  const updateReward = useCallback(
    (index: number, patch: Partial<AreaReward>) => {
      setDraft((current) => ({
        ...current,
        rewards: current.rewards.map((reward, rewardIndex) =>
          rewardIndex === index ? { ...reward, ...patch } : reward,
        ),
      }));
      scheduleSave();
    },
    [scheduleSave],
  );

  const addReward = useCallback(() => {
    setDraft((current) => ({
      ...current,
      rewards: [
        ...current.rewards,
        { label: "", text: "", priority: "", completed: false },
      ],
    }));
    scheduleSave();
  }, [scheduleSave]);

  const removeReward = useCallback(
    (index: number) => {
      setDraft((current) => ({
        ...current,
        rewards: current.rewards.filter((_, rewardIndex) => rewardIndex !== index),
      }));
      scheduleSave();
    },
    [scheduleSave],
  );

  return {
    canEdit,
    editEnabled: canEdit && editEnabled,
    setEditEnabled,
    draft,
    saveStatus,
    updateHint,
    updateReward,
    addReward,
    removeReward,
  };
}

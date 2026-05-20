import { useCallback, type Dispatch, type SetStateAction } from "react";

import { listCollectionTasks } from "../api/tauri";
import type { AreaEvent } from "../types";

export function useCollectionTaskSync(
  setLastArea: Dispatch<SetStateAction<AreaEvent | null>>,
) {
  return useCallback(() => {
    void listCollectionTasks().then((tasks) => {
      const completedIds = new Set(
        tasks.filter((task) => task.completed).map((task) => task.id),
      );
      setLastArea((current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          rewards: current.rewards.map((reward) =>
            reward.taskId
              ? { ...reward, completed: completedIds.has(reward.taskId) }
              : reward,
          ),
        };
      });
    });
  }, [setLastArea]);
}

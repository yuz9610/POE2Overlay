import type { BuildDraft } from "../types";

export function normalizeBuildDraft(raw: BuildDraft): BuildDraft {
  return {
    schemaVersion: "draft-1",
    id: raw.id ?? "",
    name: raw.name ?? "",
    gameVersion: raw.gameVersion ?? "",
    language: raw.language ?? "zh-TW",
    source: {
      site: raw.source?.site ?? "",
      author: raw.source?.author ?? "",
      url: raw.source?.url ?? "",
      updatedAt: raw.source?.updatedAt ?? "",
    },
    character: {
      classes: raw.character?.classes ?? [],
      ascendancies: raw.character?.ascendancies ?? [],
    },
    tags: raw.tags ?? [],
    overview: raw.overview ?? "",
    draft: {
      createdAt: raw.draft?.createdAt ?? "",
      promptVersion: raw.draft?.promptVersion ?? "1",
      status: raw.draft?.status ?? "raw",
      notes: raw.draft?.notes ?? "",
    },
    stages: (raw.stages ?? []).map((stage) => ({
      id: stage.id ?? "",
      label: stage.label ?? "",
      levelRange: [
        stage.levelRange?.[0] ?? 1,
        stage.levelRange?.[1] ?? 1,
      ] as [number, number],
      skillLinks: (stage.skillLinks ?? []).map((link) => ({
        text: link.text ?? "",
        ...(link.weaponSet ? { weaponSet: link.weaponSet } : {}),
      })),
      mainSkills: stage.mainSkills ?? [],
      gear: stage.gear ?? [],
      ...(stage.gearSameAsPrevious ? { gearSameAsPrevious: true } : {}),
      passives: stage.passives ?? [],
      transition: stage.transition ?? [],
      notes: stage.notes ?? [],
    })),
    extraHints: raw.extraHints ?? [],
  };
}

import type { BuildDraft, BuildDraftGear, BuildDraftGearAffix } from "../types";
import {
  sanitizeDraftPlainText,
  sanitizeDraftUrlField,
} from "./draftTextSanitize";

function normalizeAffix(raw: BuildDraftGearAffix): BuildDraftGearAffix {
  return {
    label: raw.label ?? "",
    ...(raw.note ? { note: raw.note } : {}),
    ...(raw.source ? { source: raw.source } : {}),
    ...(raw.upgradeTarget ? { upgradeTarget: true } : {}),
  };
}

function normalizeGear(raw: BuildDraftGear): BuildDraftGear {
  return {
    id: raw.id ?? "",
    slot: raw.slot ?? "weapon",
    label: raw.label ?? "",
    ...(raw.category?.trim() ? { category: raw.category.trim() } : {}),
    bases: raw.bases ?? [],
    affixes: (raw.affixes ?? []).map(normalizeAffix),
    ...(raw.weaponSet ? { weaponSet: raw.weaponSet } : {}),
  };
}

export function normalizeBuildDraft(raw: BuildDraft): BuildDraft {
  return {
    schemaVersion: "draft-1",
    id: raw.id ?? "",
    name: sanitizeDraftPlainText(raw.name ?? ""),
    gameVersion: raw.gameVersion ?? "",
    language: raw.language ?? "zh-TW",
    source: {
      site: sanitizeDraftPlainText(raw.source?.site ?? ""),
      author: sanitizeDraftPlainText(raw.source?.author ?? ""),
      url: sanitizeDraftUrlField(raw.source?.url ?? ""),
      updatedAt: raw.source?.updatedAt ?? "",
    },
    character: {
      classes: raw.character?.classes ?? [],
      ascendancies: raw.character?.ascendancies ?? [],
    },
    tags: raw.tags ?? [],
    overview: sanitizeDraftPlainText(raw.overview ?? ""),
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
      gear: stage.gearSameAsPrevious ? [] : (stage.gear ?? []).map(normalizeGear),
      ...(stage.gearSameAsPrevious ? { gearSameAsPrevious: true } : {}),
      notes: stage.notes ?? [],
    })),
    extraHints: raw.extraHints ?? [],
  };
}

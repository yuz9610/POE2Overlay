import type { BuildDraft } from "../types";

/** Extract a bare URL from markdown links, stray brackets, or URL-encoded noise. */
export function sanitizeDraftUrlField(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return "";
  }

  const markdown = trimmed.match(/\[([^\]]*)\]\(([^)]+)\)/);
  if (markdown) {
    return markdown[2].trim();
  }

  const httpMatch = trimmed.match(/https?:\/\/[^\s\]"'<>]+/);
  if (httpMatch) {
    return httpMatch[0].replace(/[)\]"'.,;]+$/, "");
  }

  return trimmed.replace(/^\[+/, "").replace(/[\]]+$/, "").trim();
}

/** Strip markdown links and common page-metadata junk from free-text fields. */
export function sanitizeDraftPlainText(value: string): string {
  let text = value.trim();
  if (!text) {
    return "";
  }

  if (text.includes("%22") && text.includes("overview%22")) {
    const afterParen = text.match(/\)\s+(.+)$/);
    if (afterParen) {
      text = afterParen[1].trim();
    }
  }

  if (text.includes("](http")) {
    const segments = text.split(/\]\([^)]*\)/);
    text = segments
      .map((segment) => segment.replace(/^[^\p{L}\p{N}]+/u, "").trim())
      .filter(Boolean)
      .join(" ");
  }

  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  return text.trim();
}

export interface DraftQualityWarning {
  path: string;
  code: string;
  message: string;
}

export function detectDraftQualityWarnings(draft: BuildDraft): DraftQualityWarning[] {
  const warnings: DraftQualityWarning[] = [];

  if (draft.source.url && /\[|%22|%\d{2}/.test(draft.source.url)) {
    warnings.push({
      path: "source.url",
      code: "urlNoise",
      message: "source.url looks like markdown or encoded metadata",
    });
  }

  if (draft.overview && (/%22|%\d{2}|\]\(http/.test(draft.overview))) {
    warnings.push({
      path: "overview",
      code: "overviewNoise",
      message: "overview may contain page metadata or markdown link residue",
    });
  }

  const stats = countDraftExtractStats(draft);

  for (const [stageIndex, stage] of draft.stages.entries()) {
    if (stage.gearSameAsPrevious) {
      continue;
    }
    for (const [gearIndex, gear] of stage.gear.entries()) {
      if (gear.slot === "weapon" && !gear.category?.trim()) {
        warnings.push({
          path: `stages[${stageIndex}].gear[${gearIndex}].category`,
          code: "weaponMissingCategory",
          message: `weapon "${gear.label}" has no category hint`,
        });
      }
    }
  }

  if (stats.gearCount === 0 && stats.skillLinkCount > 0) {
    const site = draft.source.site.toLowerCase();
    const url = draft.source.url.toLowerCase();
    let reason =
      "The guide text may not list equipment priorities, or the page could not be read fully.";
    if (site.includes("腾讯") || url.includes("docs.qq.com")) {
      reason =
        "Tencent Docs often requires login; crawlers usually only get skill snippets, not gear tables.";
    } else if (url.includes("maxroll.gg") && url.includes("planner")) {
      reason =
        "Maxroll planner pages are interactive (client-rendered); gear is not in static HTML—paste a written guide or planner export.";
    }
    warnings.push({
      path: "stages[].gear",
      code: "noGearExtracted",
      message: `No gear/affix rows in this draft (${stats.skillLinkCount} skill links captured). ${reason}`,
    });
  }

  return warnings;
}

export interface DraftExtractStats {
  stageCount: number;
  skillLinkCount: number;
  gearCount: number;
  affixCount: number;
}

export function countStageExtractStats(stage: BuildDraft["stages"][number]): {
  skillLinkCount: number;
  gearCount: number;
  affixCount: number;
  gearInherited: boolean;
} {
  if (stage.gearSameAsPrevious) {
    return {
      skillLinkCount: stage.skillLinks.length,
      gearCount: 0,
      affixCount: 0,
      gearInherited: true,
    };
  }
  let affixCount = 0;
  for (const item of stage.gear) {
    affixCount += item.affixes?.length ?? 0;
  }
  return {
    skillLinkCount: stage.skillLinks.length,
    gearCount: stage.gear.length,
    affixCount,
    gearInherited: false,
  };
}

/** Count extracted content across all stages (gear skips inherited stages). */
export function countDraftExtractStats(draft: BuildDraft): DraftExtractStats {
  let skillLinkCount = 0;
  let gearCount = 0;
  let affixCount = 0;
  for (const stage of draft.stages) {
    skillLinkCount += stage.skillLinks.length;
    if (stage.gearSameAsPrevious) {
      continue;
    }
    gearCount += stage.gear.length;
    for (const item of stage.gear) {
      affixCount += item.affixes?.length ?? 0;
    }
  }
  return {
    stageCount: draft.stages.length,
    skillLinkCount,
    gearCount,
    affixCount,
  };
}

/** @deprecated Use countDraftExtractStats */
export function countDraftGearStats(draft: BuildDraft): DraftExtractStats {
  return countDraftExtractStats(draft);
}

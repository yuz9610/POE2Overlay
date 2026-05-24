import { SMOKE_SKILL_SLUGS } from "../../poe2db_catalog_util.mjs";
import {
  createChange,
  displayNameForLocale,
  localeGaps,
  localizedSnapshot,
  summarizeDomainChanges,
} from "./diff-util.mjs";

export function diffSkills(baselineSkills, candidateSkills, locales, { smoke = false } = {}) {
  const changes = [];
  const baselineGems = baselineSkills?.gems ?? [];
  const candidateGems = candidateSkills?.gems ?? [];

  const baselineBySlug = new Map(baselineGems.map((gem) => [gem.slug, gem]));

  for (const gem of candidateGems) {
    if (smoke && !SMOKE_SKILL_SLUGS.includes(gem.slug)) {
      continue;
    }
    const baseline = baselineBySlug.get(gem.slug);
    if (!baseline) {
      changes.push(
        createChange({
          domain: "skills",
          kind: "added",
          severity: "info",
          code: "gem_added",
          recordId: gem.slug,
          message: `New skill gem ${gem.slug}`,
        }),
      );
      continue;
    }
    baselineBySlug.delete(gem.slug);

    const baselineName = baseline.name ?? "";
    const candidateName = displayNameForLocale(gem.displayName, "zh-TW");
    if (baselineName && candidateName && baselineName !== candidateName) {
      changes.push(
        createChange({
          domain: "skills",
          kind: "changed",
          severity: "info",
          code: "display_name_changed",
          recordId: gem.slug,
          message: `Skill ${gem.slug} zh-TW display changed ${baselineName} -> ${candidateName}`,
          details: { before: baselineName, after: candidateName },
        }),
      );
    }

    const missingLocales = localeGaps(gem.displayName, locales);
    if (missingLocales.length > 0) {
      changes.push(
        createChange({
          domain: "skills",
          kind: "changed",
          severity: "warning",
          code: "locale_gap",
          recordId: gem.slug,
          message: `Skill ${gem.slug} missing locales: ${missingLocales.join(", ")}`,
          details: {
            missingLocales,
            baselineDisplayNames: { "zh-TW": baseline.name ?? "" },
            candidateDisplayNames: localizedSnapshot(gem.displayName, locales),
            before: { "zh-TW": baseline.name ?? "" },
            after: localizedSnapshot(gem.displayName, locales),
          },
        }),
      );
    }
  }

  for (const [slug, baseline] of baselineBySlug) {
    if (smoke && !SMOKE_SKILL_SLUGS.includes(slug)) {
      continue;
    }
    changes.push(
      createChange({
        domain: "skills",
        kind: "removed",
        severity: "warning",
        code: "gem_removed",
        recordId: slug,
        message: `catalog.db gem ${slug} (${baseline.name}) missing from normalized output`,
        details: {
          baselineDisplayNames: { "zh-TW": baseline.name ?? "" },
          before: { "zh-TW": baseline.name ?? "" },
          after: null,
        },
      }),
    );
  }

  return { changes, summary: summarizeDomainChanges(changes) };
}

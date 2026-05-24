import {
  createChange,
  displayNameForLocale,
  localeGaps,
  localizedSnapshot,
  summarizeDomainChanges,
} from "./diff-util.mjs";

export function diffItemBases(baselineItemBases, candidateItemBases, locales, { smoke = false } = {}) {
  const changes = [];
  const baselineBases = baselineItemBases?.bases ?? [];
  const candidateBases = candidateItemBases?.bases ?? [];

  const baselineBySlug = new Map(
    baselineBases.map((base) => [base.itemSlug || base.name, base]),
  );

  for (const base of candidateBases) {
    const slug = base.id ?? base.sourceIds?.poe2dbItemSlug ?? "";
    if (!slug) {
      continue;
    }
    if (smoke && slug !== "Crude_Claw" && !slug.includes("Claw")) {
      continue;
    }
    const baseline = baselineBySlug.get(slug);
    if (!baseline) {
      changes.push(
        createChange({
          domain: "item-bases",
          kind: "added",
          severity: "info",
          code: "base_added",
          recordId: slug,
          message: `New item base ${slug}`,
        }),
      );
      continue;
    }
    baselineBySlug.delete(slug);

    const baselineName = baseline.name ?? "";
    const candidateName = displayNameForLocale(base.displayName, "zh-TW");
    if (baselineName && candidateName && baselineName !== candidateName) {
      changes.push(
        createChange({
          domain: "item-bases",
          kind: "changed",
          severity: "info",
          code: "display_name_changed",
          recordId: slug,
          message: `Item base ${slug} zh-TW display changed ${baselineName} -> ${candidateName}`,
        }),
      );
    }

    const missingLocales = localeGaps(base.displayName, locales);
    if (missingLocales.length > 0) {
      changes.push(
        createChange({
          domain: "item-bases",
          kind: "changed",
          severity: "warning",
          code: "locale_gap",
          recordId: slug,
          message: `Item base ${slug} missing locales: ${missingLocales.join(", ")}`,
          details: {
            missingLocales,
            baselineDisplayNames: { "zh-TW": baseline.name ?? "" },
            candidateDisplayNames: localizedSnapshot(base.displayName, locales),
            before: { "zh-TW": baseline.name ?? "" },
            after: localizedSnapshot(base.displayName, locales),
          },
        }),
      );
    }
  }

  for (const [slug, baseline] of baselineBySlug) {
    if (smoke && slug !== "Crude_Claw" && !slug.includes("Claw")) {
      continue;
    }
    changes.push(
      createChange({
        domain: "item-bases",
        kind: "removed",
        severity: "warning",
        code: "base_removed",
        recordId: slug,
        message: `catalog.db item base ${slug} (${baseline.name}) missing from normalized output`,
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

import {
  createChange,
  displayNameForLocale,
  localeGaps,
  localizedSnapshot,
  summarizeDomainChanges,
} from "./diff-util.mjs";

export function diffModifiers(baselineModifiers, candidateModifiers, locales, { smoke = false } = {}) {
  const changes = [];
  const baselineFamilies = baselineModifiers?.families ?? [];
  const candidateFamilies = candidateModifiers?.families ?? [];
  const baselineTiers = baselineModifiers?.tiers ?? [];
  const candidateTiers = candidateModifiers?.tiers ?? [];

  const baselineFamilyById = new Map(baselineFamilies.map((family) => [family.id, family]));
  for (const family of candidateFamilies) {
    const baseline = baselineFamilyById.get(family.id);
    if (!baseline) {
      changes.push(
        createChange({
          domain: "modifiers",
          kind: "added",
          severity: "info",
          code: "family_added",
          recordId: family.id,
          message: `New modifier family ${family.id}`,
        }),
      );
      continue;
    }
    baselineFamilyById.delete(family.id);

    const missingLocales = localeGaps(family.displayName, locales);
    if (missingLocales.length > 0) {
      changes.push(
        createChange({
          domain: "modifiers",
          kind: "changed",
          severity: "warning",
          code: "locale_gap",
          recordId: family.id,
          message: `Modifier family ${family.id} missing locales: ${missingLocales.join(", ")}`,
          details: {
            missingLocales,
            baselineDisplayNames: { "zh-TW": baseline.label ?? "" },
            candidateDisplayNames: localizedSnapshot(family.displayName, locales),
            before: { "zh-TW": baseline.label ?? "" },
            after: localizedSnapshot(family.displayName, locales),
          },
        }),
      );
    }

    const baselineLabel = baseline.label ?? "";
    const candidateLabel = displayNameForLocale(family.displayName, "zh-TW");
    if (baselineLabel && candidateLabel && baselineLabel !== candidateLabel) {
      changes.push(
        createChange({
          domain: "modifiers",
          kind: "changed",
          severity: "info",
          code: "family_label_changed",
          recordId: family.id,
          message: `Modifier family ${family.id} label changed ${baselineLabel} -> ${candidateLabel}`,
          details: { before: baselineLabel, after: candidateLabel },
        }),
      );
    }
  }

  for (const [familyId, baseline] of baselineFamilyById) {
    changes.push(
      createChange({
        domain: "modifiers",
        kind: "removed",
        severity: "warning",
        code: "family_removed",
        recordId: familyId,
        message: `catalog.db modifier family ${familyId} (${baseline.label}) missing from normalized output`,
        details: {
          baselineDisplayNames: { "zh-TW": baseline.label ?? "" },
          before: { "zh-TW": baseline.label ?? "" },
          after: null,
        },
      }),
    );
  }

  const baselineTierByKey = new Map(baselineTiers.map((tier) => [tier.rowKey, tier]));
  for (const tier of candidateTiers) {
    const rowKey = tier.sourceIds?.rowKey ?? "";
    if (!rowKey) {
      continue;
    }
    const baseline = baselineTierByKey.get(rowKey);
    if (!baseline) {
      changes.push(
        createChange({
          domain: "modifiers",
          kind: "added",
          severity: "info",
          code: "tier_added",
          recordId: rowKey,
          message: `New modifier tier ${rowKey}`,
          details: { familyId: tier.familyId },
        }),
      );
      continue;
    }
    baselineTierByKey.delete(rowKey);

    if (baseline.modText && tier.modText) {
      const baselineText = displayNameForLocale({ values: { "zh-TW": baseline.modText } }, "zh-TW");
      const candidateText = displayNameForLocale(tier.modText, "zh-TW");
      if (baselineText !== candidateText) {
        changes.push(
          createChange({
            domain: "modifiers",
            kind: "changed",
            severity: "info",
            code: "tier_text_changed",
            recordId: rowKey,
            message: `Modifier tier ${rowKey} text changed`,
          }),
        );
      }
    }
  }

  for (const [rowKey, baseline] of baselineTierByKey) {
    if (smoke && !baseline.categorySlug?.includes("Claw")) {
      continue;
    }
    changes.push(
      createChange({
        domain: "modifiers",
        kind: "removed",
        severity: "warning",
        code: "tier_removed",
        recordId: rowKey,
        message: `catalog.db modifier tier ${rowKey} missing from normalized output`,
        details: { familyId: baseline.familyId },
      }),
    );
  }

  return { changes, summary: summarizeDomainChanges(changes) };
}

type Translator = (key: string, options?: Record<string, unknown>) => string;

const FALLBACK_NUMERALS: ReadonlyArray<string> = [
  "零",
  "一",
  "二",
  "三",
  "四",
  "五",
  "六",
  "七",
  "八",
  "九",
  "十",
] as const;

const FALLBACK_TEEN_PREFIX = "十";

function readNumeralTable(t: Translator): readonly string[] {
  const value = t("area.chapterNumerals", {
    returnObjects: true,
    defaultValue: FALLBACK_NUMERALS as unknown as string[],
  }) as unknown;
  return Array.isArray(value) && value.length >= 11
    ? (value as string[])
    : FALLBACK_NUMERALS;
}

function chapterNumeral(value: number, t: Translator): string {
  const table = readNumeralTable(t);
  if (value <= 0) {
    return String(value);
  }
  if (value <= 10) {
    return table[value] ?? String(value);
  }
  if (value < 20) {
    const teenPrefix = t("area.chapterTeenPrefix", {
      defaultValue: FALLBACK_TEEN_PREFIX,
    });
    const ones = table[value - 10] ?? String(value - 10);
    return `${teenPrefix}${ones}`;
  }
  return String(value);
}

export function formatChapterLabel(
  section: string | null | undefined,
  t: Translator,
) {
  const trimmed = section?.trim();
  if (!trimmed) {
    return undefined;
  }

  const actMatch = /^ACT(\d+)$/i.exec(trimmed);
  if (actMatch) {
    const numeral = chapterNumeral(Number(actMatch[1]), t);
    return t("area.chapterFormat", { numeral });
  }

  return trimmed;
}

const CHAPTER_NUMERALS = [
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

function chapterNumeral(value: number): string {
  if (value <= 0) {
    return String(value);
  }
  if (value <= 10) {
    return CHAPTER_NUMERALS[value];
  }
  if (value < 20) {
    return `十${CHAPTER_NUMERALS[value - 10]}`;
  }
  return String(value);
}

export function formatChapterLabel(section: string | null | undefined) {
  const trimmed = section?.trim();
  if (!trimmed) {
    return undefined;
  }

  const actMatch = /^ACT(\d+)$/i.exec(trimmed);
  if (actMatch) {
    return `第${chapterNumeral(Number(actMatch[1]))}章`;
  }

  return trimmed;
}

export function skillPartClassName(part: {
  emphasize?: boolean;
  supportAttribute?: string;
}) {
  return (
    [
      part.emphasize ? "build-card__main-skill" : undefined,
      part.supportAttribute ? "build-card__support-skill" : undefined,
      part.supportAttribute
        ? `build-card__support-skill--${part.supportAttribute}`
        : undefined,
    ]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

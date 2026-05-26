export function skillPartClassName(part: {
  emphasize?: boolean;
  supportAttribute?: string;
  missing?: boolean;
}) {
  return (
    [
      part.emphasize ? "build-card__main-skill" : undefined,
      part.supportAttribute ? "build-card__support-skill" : undefined,
      part.supportAttribute
        ? `build-card__support-skill--${part.supportAttribute}`
        : undefined,
      part.missing ? "build-card__skill-missing" : undefined,
    ]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

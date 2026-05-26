import { Fragment } from "react";
import type { BuildStage } from "../../types";
import type { GemIndex } from "../../utils/gemIndex";
import { slugToFallbackLabel } from "../../utils/gemIndex";
import { normalizeSkillLink, weaponSetLabel } from "../../utils/buildSkillLinks";
import { skillPartClassName } from "./skillPartClassName";

export function BuildSkillLinksList({
  stage,
  gemIndex,
}: {
  stage: BuildStage;
  gemIndex: GemIndex | null;
}) {
  if (!stage.skillLinks.length) {
    return <p className="build-card__overview">No skill links configured.</p>;
  }

  return (
    <ul className="build-card__list">
      {stage.skillLinks.map((entry, index) => {
        const { gemRefs, weaponSet } = normalizeSkillLink(entry);
        const setLabel = weaponSetLabel(weaponSet);
        const isSpirit = gemIndex?.isSpiritSkillLink(gemRefs) ?? false;
        const linkKey = gemRefs.join("|");
        const parts = gemIndex
          ? gemIndex.parseSkillLinkDisplay(gemRefs, stage.mainSkillRefs)
          : gemRefs.map((slug) => ({
              label: slugToFallbackLabel(slug),
              emphasize: false,
              missing: true,
            }));
        return (
          <li
            key={`${stage.id}-${index}-${linkKey}-${weaponSet ?? "none"}`}
            className={
              isSpirit
                ? "build-card__skill-link build-card__skill-link--spirit"
                : "build-card__skill-link"
            }
          >
            <strong>
              {setLabel && (
                <span className="build-card__weapon-set" aria-label={`Weapon set ${setLabel}`}>
                  {setLabel}
                </span>
              )}
              {parts.map((part, partIndex) => (
                <Fragment key={`${index}-${partIndex}-${part.label}`}>
                  {partIndex > 0 && " - "}
                  <span className={skillPartClassName(part)}>{part.label}</span>
                </Fragment>
              ))}
            </strong>
          </li>
        );
      })}
    </ul>
  );
}

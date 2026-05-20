import { Fragment } from "react";
import type { BuildStage } from "../../types";
import type { GemIndex } from "../../utils/gemIndex";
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
        const { link, weaponSet } = normalizeSkillLink(entry);
        const setLabel = weaponSetLabel(weaponSet);
        const isSpirit = gemIndex?.isSpiritSkillLink(link) ?? false;
        return (
          <li
            key={`${stage.id}-${index}-${link}-${weaponSet ?? "none"}`}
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
              {gemIndex ? (
                gemIndex
                  .parseSkillLinkDisplay(link, stage.mainSkills)
                  .map((part, partIndex) => (
                    <Fragment key={`${index}-${partIndex}-${part.label}`}>
                      {partIndex > 0 && " - "}
                      <span className={skillPartClassName(part)}>{part.label}</span>
                    </Fragment>
                  ))
              ) : (
                link
              )}
            </strong>
          </li>
        );
      })}
    </ul>
  );
}

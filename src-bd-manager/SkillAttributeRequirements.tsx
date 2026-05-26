import { useTranslation } from "react-i18next";
import type { BuildSkillLinkEntry } from "../src/types";
import {
  formatSpiritReservationLabel,
  stageAttributesFromSupportTotals,
} from "../src/utils/buildDisplay";
import type { GemIndex } from "../src/utils/gemIndex";
import { partsFromEntry } from "./skillLinkUtils";

interface SkillAttributeRequirementsProps {
  gemIndex: GemIndex | null;
  skillLinks: BuildSkillLinkEntry[];
}

function linksWithGems(skillLinks: BuildSkillLinkEntry[]): BuildSkillLinkEntry[] {
  return skillLinks.filter((entry) => partsFromEntry(entry).length > 0);
}

export function SkillAttributeRequirements({
  gemIndex,
  skillLinks,
}: SkillAttributeRequirementsProps) {
  const { t } = useTranslation();
  const activeLinks = linksWithGems(skillLinks);

  if (activeLinks.length === 0) {
    return null;
  }

  if (!gemIndex) {
    return (
      <p className="bd-skill-requirements bd-skill-requirements--loading">
        {t("skills.requirementsLoading")}
      </p>
    );
  }

  const supportTotals = gemIndex.sumSupportAttributes(activeLinks);
  const spiritTotals = gemIndex.sumSpiritReservation(activeLinks);
  const attributes = stageAttributesFromSupportTotals(supportTotals) ?? {
    strength: 0,
    dexterity: 0,
    intelligence: 0,
  };
  const spiritLabel = formatSpiritReservationLabel(
    spiritTotals.reservationSpirit,
    spiritTotals.extraReservationSpirit,
  );

  return (
    <div className="bd-skill-requirements">
      <span className="bd-skill-requirements-label">{t("skills.requirementsLabel")}</span>
      <div
        className="bd-skill-requirements-stats"
        aria-label={t("skills.requirementsAria")}
      >
        <span className="bd-skill-req-item bd-skill-req-item--strength">
          {t("skills.requirementsStrength")} <strong>{attributes.strength}</strong>
        </span>
        <span className="bd-skill-req-item bd-skill-req-item--dexterity">
          {t("skills.requirementsDexterity")} <strong>{attributes.dexterity}</strong>
        </span>
        <span className="bd-skill-req-item bd-skill-req-item--intelligence">
          {t("skills.requirementsIntelligence")} <strong>{attributes.intelligence}</strong>
        </span>
        <span className="bd-skill-req-item bd-skill-req-item--spirit">
          {t("skills.requirementsSpirit")}{" "}
          <strong>{spiritLabel.length > 0 ? spiritLabel : "0"}</strong>
        </span>
      </div>
      <p className="bd-skill-requirements-note">
        {t("skills.requirementsNote")}
      </p>
    </div>
  );
}

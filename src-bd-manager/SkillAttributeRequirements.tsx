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
  const activeLinks = linksWithGems(skillLinks);

  if (activeLinks.length === 0) {
    return null;
  }

  if (!gemIndex) {
    return (
      <p className="bd-skill-requirements bd-skill-requirements--loading">
        屬性需求：寶石 catalog 載入中…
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
      <span className="bd-skill-requirements-label">屬性需求</span>
      <div className="bd-skill-requirements-stats" aria-label="技能連結屬性與精魂需求">
        <span className="bd-skill-req-item bd-skill-req-item--strength">
          力量 <strong>{attributes.strength}</strong>
        </span>
        <span className="bd-skill-req-item bd-skill-req-item--dexterity">
          敏捷 <strong>{attributes.dexterity}</strong>
        </span>
        <span className="bd-skill-req-item bd-skill-req-item--intelligence">
          智慧 <strong>{attributes.intelligence}</strong>
        </span>
        <span className="bd-skill-req-item bd-skill-req-item--spirit">
          精魂{" "}
          <strong>{spiritLabel.length > 0 ? spiritLabel : "0"}</strong>
        </span>
      </div>
      <p className="bd-skill-requirements-note">
        輔助寶石屬性加總；精魂為精魂技能保留與輔助額外保留。
      </p>
    </div>
  );
}

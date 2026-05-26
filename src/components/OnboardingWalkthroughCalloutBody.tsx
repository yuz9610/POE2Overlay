import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { OnboardingWalkthroughTarget } from "../app/onboardingWalkthroughSteps";
import {
  BuildStageAttributesSummary,
  PassivePointsSummary,
} from "../utils/buildDisplay";

function LegendRow({
  ui,
  desc,
}: {
  ui: ReactNode;
  desc: string;
}) {
  return (
    <li className="onboarding-walkthrough__legend-row">
      <span className="onboarding-walkthrough__legend-ui">{ui}</span>
      <span className="onboarding-walkthrough__legend-desc">{desc}</span>
    </li>
  );
}

function EquipmentWalkthroughLegend() {
  const { t } = useTranslation();
  return (
    <div className="onboarding-walkthrough__legend">
      <p className="onboarding-walkthrough__legend-lead">
        {t("onboarding.legend.equipmentLead")}
      </p>
      <ul className="onboarding-walkthrough__legend-list">
        <LegendRow
          ui={
            <span className="build-card__gear-toggle-list">
              <span className="build-card__gear-toggle build-card__gear-toggle--visible">
                {t("onboarding.legend.equipmentSampleSlot1")}
              </span>
              <span className="build-card__gear-toggle-sep">/</span>
              <span className="build-card__gear-toggle">
                {t("onboarding.legend.equipmentSampleSlot2")}
              </span>
            </span>
          }
          desc={t("onboarding.legend.equipmentToggleLabel")}
        />
        <LegendRow
          ui={
            <span className="build-card__title">
              {t("onboarding.legend.equipmentSampleTitle")}
            </span>
          }
          desc={t("onboarding.legend.equipmentTitleLabel")}
        />
        <LegendRow
          ui={
            <span className="build-card__affix build-card__affix--prefix">
              <span>{t("onboarding.legend.equipmentSamplePrefixLabel")}</span>
              <strong>P3</strong>
            </span>
          }
          desc={t("onboarding.legend.equipmentPrefixDesc")}
        />
        <LegendRow
          ui={
            <span className="build-card__affix build-card__affix--suffix">
              <span>{t("onboarding.legend.equipmentSampleSuffixLabel")}</span>
              <strong>S3</strong>
            </span>
          }
          desc={t("onboarding.legend.equipmentSuffixDesc")}
        />
      </ul>
    </div>
  );
}

function SkillsWalkthroughLegend() {
  const { t } = useTranslation();
  return (
    <div className="onboarding-walkthrough__legend">
      <p className="onboarding-walkthrough__legend-lead">
        {t("onboarding.legend.skillsLead")}
      </p>
      <ul className="onboarding-walkthrough__legend-list">
        <LegendRow
          ui={
            <BuildStageAttributesSummary
              attributes={{ strength: 5, dexterity: 0, intelligence: 0 }}
              reservationSpirit={30}
              extraReservationSpirit={0}
            />
          }
          desc={t("onboarding.legend.skillsAttributesDesc")}
        />
        <LegendRow
          ui={<span className="build-card__weapon-set">S1</span>}
          desc={t("onboarding.legend.skillsWeaponSetDesc")}
        />
        <LegendRow
          ui={
            <span className="build-card__list">
              <span className="build-card__skill-link">
                <strong>
                  <span className="build-card__main-skill">
                    {t("onboarding.legend.skillsMainSkillSample")}
                  </span>
                </strong>
              </span>
            </span>
          }
          desc={t("onboarding.legend.skillsMainSkillDesc")}
        />
        <LegendRow
          ui={
            <span className="build-card__support-skill build-card__support-skill--strength">
              {t("onboarding.legend.skillsSupportSample")}
            </span>
          }
          desc={t("onboarding.legend.skillsSupportDesc")}
        />
        <LegendRow
          ui={
            <span className="build-card__list">
              <span className="build-card__skill-link build-card__skill-link--spirit">
                <strong>
                  <span>{t("onboarding.legend.skillsSpiritSample")}</span>
                </strong>
              </span>
            </span>
          }
          desc={t("onboarding.legend.skillsSpiritDesc")}
        />
      </ul>
    </div>
  );
}

function PassivesWalkthroughLegend() {
  const { t } = useTranslation();
  return (
    <div className="onboarding-walkthrough__legend">
      <p className="onboarding-walkthrough__legend-lead">
        {t("onboarding.legend.passivesLead")}
      </p>
      <ul className="onboarding-walkthrough__legend-list">
        <LegendRow
          ui={
            <PassivePointsSummary
              points={{ total: 12, weaponSet1: 1, weaponSet2: 0 }}
            />
          }
          desc={t("onboarding.legend.passivesPointsDesc")}
        />
        <LegendRow
          ui={
            <span className="build-card__overview">
              {t("onboarding.legend.passivesNoPlanText")}
            </span>
          }
          desc={t("onboarding.legend.passivesNoPlanDesc")}
        />
      </ul>
    </div>
  );
}

export function OnboardingWalkthroughCalloutBody({
  target,
  body,
}: {
  target: OnboardingWalkthroughTarget;
  body: string;
}) {
  switch (target) {
    case "build-equipment":
      return <EquipmentWalkthroughLegend />;
    case "build-skills":
      return <SkillsWalkthroughLegend />;
    case "build-passives":
      return <PassivesWalkthroughLegend />;
    default:
      return <p>{body}</p>;
  }
}

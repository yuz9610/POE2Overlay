import type { ReactNode } from "react";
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
  return (
    <div className="onboarding-walkthrough__legend">
      <p className="onboarding-walkthrough__legend-lead">
        依目前等級，顯示此 BD 最適合的底材、最適合的詞綴，以及各詞綴可湊到的最高
        tier（不是背包鑑定結果）。
      </p>
      <ul className="onboarding-walkthrough__legend-list">
        <LegendRow
          ui={
            <span className="build-card__gear-toggle-list">
              <span className="build-card__gear-toggle build-card__gear-toggle--visible">
                弓
              </span>
              <span className="build-card__gear-toggle-sep">/</span>
              <span className="build-card__gear-toggle">箭袋</span>
            </span>
          }
          desc="點擊切換槽位詳情"
        />
        <LegendRow
          ui={<span className="build-card__title">弓 短弓 / 反曲弓</span>}
          desc="槽位，目前階段底材 / 下一階段底材"
        />
        <LegendRow
          ui={
            <span className="build-card__affix build-card__affix--prefix">
              <span>物理點傷</span>
              <strong>P3</strong>
            </span>
          }
          desc="前綴 · P=Prefix · tier 數字越小越高"
        />
        <LegendRow
          ui={
            <span className="build-card__affix build-card__affix--suffix">
              <span>攻擊速度</span>
              <strong>S3</strong>
            </span>
          }
          desc="後綴 · S=Suffix · tier 數字越小越高"
        />
      </ul>
    </div>
  );
}

function SkillsWalkthroughLegend() {
  return (
    <div className="onboarding-walkthrough__legend">
      <p className="onboarding-walkthrough__legend-lead">
        依目前等級對應 stage，列出全部技能連結與輔助需求。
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
          desc="輔助技能需要的屬性，以及需要的總精魂數量"
        />
        <LegendRow
          ui={<span className="build-card__weapon-set">S1</span>}
          desc="武器套裝 1"
        />
        <LegendRow
          ui={
            <span className="build-card__list">
              <span className="build-card__skill-link">
                <strong>
                  <span className="build-card__main-skill">冰霜射擊</span>
                </strong>
              </span>
            </span>
          }
          desc="在 mainSkills 中 → 優先升級"
        />
        <LegendRow
          ui={
            <span className="build-card__support-skill build-card__support-skill--strength">
              元素武裝 I(1)
            </span>
          }
          desc="輔助技能，需要的 lv1 的輔助技能寶石"
        />
        <LegendRow
          ui={
            <span className="build-card__list">
              <span className="build-card__skill-link build-card__skill-link--spirit">
                <strong>
                  <span>閃電之捷</span>
                </strong>
              </span>
            </span>
          }
          desc="精魂保留技能"
        />
      </ul>
    </div>
  );
}

function PassivesWalkthroughLegend() {
  return (
    <div className="onboarding-walkthrough__legend">
      <p className="onboarding-walkthrough__legend-lead">
        天賦節點路徑尚未支援；標題列仍可依 BD 顯示 stage 與預期點數。
      </p>
      <ul className="onboarding-walkthrough__legend-list">
        <LegendRow
          ui={
            <PassivePointsSummary
              points={{ total: 12, weaponSet1: 1, weaponSet2: 0 }}
            />
          }
          desc="總天賦點-套裝1-套裝2"
        />
        <LegendRow
          ui={
            <span className="build-card__overview">
              No passive plan configured.
            </span>
          }
          desc="節點列表尚未支援"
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

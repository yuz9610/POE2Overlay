import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import type { BuildPassivePoints, BuildStageAttributes } from "../types";
import type { SupportAttributeTotals } from "./gemIndex";

const ATTRIBUTE_KEYS = ["strength", "dexterity", "intelligence"] as const;

export interface ParsedStageAttributeTotals {
  attributes?: BuildStageAttributes;
  reservationSpirit?: number;
  extraReservationSpirit?: number;
}

export function formatSpiritReservationLabel(
  reservationSpirit: number,
  extraReservationSpirit: number,
) {
  if (reservationSpirit <= 0 && extraReservationSpirit <= 0) {
    return "";
  }
  if (extraReservationSpirit > 0) {
    return `${reservationSpirit}(${extraReservationSpirit})`;
  }
  return String(reservationSpirit);
}

export function formatSpiritReservationSuffix(
  reservationSpirit: number,
  extraReservationSpirit: number,
) {
  const label = formatSpiritReservationLabel(
    reservationSpirit,
    extraReservationSpirit,
  );
  return label ? `-${label}` : "";
}

export function formatSpiritReservationDelta(
  reservationDelta: number,
  extraReservationDelta: number,
) {
  if (reservationDelta === 0 && extraReservationDelta === 0) {
    return "";
  }
  const sign = (value: number) => (value >= 0 ? `+${value}` : String(value));
  if (extraReservationDelta === 0) {
    return sign(reservationDelta);
  }
  return `${sign(reservationDelta)}(${sign(extraReservationDelta)})`;
}

export function parseAttributeTotalsString(
  value: string,
): ParsedStageAttributeTotals | undefined {
  const parts = value.split("-").map((part) => part.trim());
  if (parts.length < 3 || parts.length > 4) {
    return undefined;
  }

  const numericParts = parts.slice(0, 3).map((part) => Number(part));
  if (numericParts.some((n) => !Number.isFinite(n))) {
    return undefined;
  }

  const result: ParsedStageAttributeTotals = {
    attributes: {
      strength: numericParts[0],
      dexterity: numericParts[1],
      intelligence: numericParts[2],
    },
  };

  if (parts.length === 4) {
    const spiritPart = parts[3];
    const spiritMatch = spiritPart.match(/^(\d+)\((\d+)\)$/);
    if (spiritMatch) {
      result.reservationSpirit = Number(spiritMatch[1]);
      result.extraReservationSpirit = Number(spiritMatch[2]);
    } else if (/^\d+$/.test(spiritPart)) {
      result.reservationSpirit = Number(spiritPart);
      result.extraReservationSpirit = 0;
    } else {
      return undefined;
    }
    if (
      !Number.isFinite(result.reservationSpirit) ||
      !Number.isFinite(result.extraReservationSpirit)
    ) {
      return undefined;
    }
  }

  return result;
}

export function formatPassivePointsSummary(points?: BuildPassivePoints) {
  if (!points || !Number.isFinite(points.total)) {
    return undefined;
  }
  const weaponSet1 = points.weaponSet1 ?? 0;
  const weaponSet2 = points.weaponSet2 ?? 0;
  return `${points.total}-${weaponSet1}-${weaponSet2}`;
}

export function stageAttributesFromSupportTotals(
  gemTotals?: SupportAttributeTotals,
): BuildStageAttributes | undefined {
  if (
    !gemTotals ||
    (gemTotals.strength <= 0 &&
      gemTotals.dexterity <= 0 &&
      gemTotals.intelligence <= 0)
  ) {
    return undefined;
  }
  return {
    strength: gemTotals.strength,
    dexterity: gemTotals.dexterity,
    intelligence: gemTotals.intelligence,
  };
}

export function BuildStageAttributesSummary({
  attributes,
  reservationSpirit,
  extraReservationSpirit,
}: {
  attributes?: BuildStageAttributes;
  reservationSpirit?: number;
  extraReservationSpirit?: number;
}) {
  const { t } = useTranslation();
  const hasAttributes =
    attributes &&
    (attributes.strength > 0 ||
      attributes.dexterity > 0 ||
      attributes.intelligence > 0);
  const hasSpiritReservation =
    typeof reservationSpirit === "number" && reservationSpirit > 0;
  const hasExtraSpiritReservation =
    typeof extraReservationSpirit === "number" && extraReservationSpirit > 0;
  const hasSpirit = hasSpiritReservation || hasExtraSpiritReservation;

  if (!hasAttributes && !hasSpirit) {
    return null;
  }

  return (
    <span
      className="build-card__attribute-stats"
      aria-label={
        hasSpirit
          ? t("cards.attributesAriaWithSpirit")
          : t("cards.attributesAria")
      }
    >
      {hasAttributes ? (
        <>
          <span className="build-card__attribute-stats__value build-card__attribute-stats__value--strength">
            {attributes.strength}
          </span>
          <span className="build-card__attribute-stats__sep" aria-hidden="true">
            -
          </span>
          <span className="build-card__attribute-stats__value build-card__attribute-stats__value--dexterity">
            {attributes.dexterity}
          </span>
          <span className="build-card__attribute-stats__sep" aria-hidden="true">
            -
          </span>
          <span className="build-card__attribute-stats__value build-card__attribute-stats__value--intelligence">
            {attributes.intelligence}
          </span>
        </>
      ) : null}
      {hasSpirit ? (
        <>
          {hasAttributes ? (
            <span className="build-card__attribute-stats__sep" aria-hidden="true">
              -
            </span>
          ) : null}
          <span className="build-card__attribute-stats__value build-card__attribute-stats__value--spirit">
            {formatSpiritReservationLabel(
              reservationSpirit ?? 0,
              extraReservationSpirit ?? 0,
            )}
          </span>
        </>
      ) : null}
    </span>
  );
}

export function ColoredAttributeDelta({ delta }: { delta: string }) {
  const parts = delta.split("/").map((part) => part.trim());
  if (parts.length !== 3 && parts.length !== 4) {
    return <span className="build-card__transition-delta">（{delta}）</span>;
  }

  const keys =
    parts.length === 4
      ? ([...ATTRIBUTE_KEYS, "spirit"] as const)
      : ATTRIBUTE_KEYS;

  return (
    <span className="build-card__transition-delta">
      （
      {parts.map((part, index) => (
        <Fragment key={keys[index]}>
          {index > 0 && (
            <span className="build-card__attribute-stats__sep" aria-hidden="true">
              {" / "}
            </span>
          )}
          <span
            className={`build-card__attribute-stats__value build-card__attribute-stats__value--${keys[index]}`}
          >
            {part}
          </span>
        </Fragment>
      ))}
      ）
    </span>
  );
}

export function PassivePointsSummary({
  points,
}: {
  points?: BuildPassivePoints;
}) {
  const { t } = useTranslation();
  const summary = formatPassivePointsSummary(points);
  if (!summary) {
    return null;
  }

  return (
    <span
      className="build-card__passive-points"
      aria-label={t("cards.passivePointsAria")}
    >
      {summary}
    </span>
  );
}

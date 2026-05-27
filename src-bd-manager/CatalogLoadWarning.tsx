import { useTranslation } from "react-i18next";
import type { CatalogLoadState } from "./useBdCatalog";

interface CatalogLoadWarningProps {
  areas: CatalogLoadState<unknown>;
  gear: CatalogLoadState<unknown>;
  gems: CatalogLoadState<unknown>;
}

export function CatalogLoadWarning({
  areas,
  gear,
  gems,
}: CatalogLoadWarningProps) {
  const { t } = useTranslation();

  const failures: { id: string; message: string }[] = [];
  if (areas.status === "error") {
    failures.push({ id: "areas", message: areas.message });
  }
  if (gear.status === "error") {
    failures.push({ id: "gear", message: gear.message });
  }
  if (gems.status === "error") {
    failures.push({ id: "gems", message: gems.message });
  }

  if (failures.length === 0) {
    return null;
  }

  return (
    <div className="bd-catalog-warning" role="alert">
      <p>{t("detail.catalogPartialFailure")}</p>
      <ul className="bd-catalog-warning-list">
        {failures.map((failure) => (
          <li key={failure.id}>
            <strong>{t(`detail.catalogName.${failure.id}`)}</strong>
            {": "}
            <code>{failure.message}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

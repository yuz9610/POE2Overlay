import { useTranslation } from "react-i18next";

export function StagePassivesPanel() {
  const { t } = useTranslation();
  return (
    <section className="bd-stage-module bd-stage-module--passives">
      <h3 className="bd-stage-module-title">{t("passives.moduleTitle")}</h3>
      <p className="bd-stage-module-empty">{t("passives.notSupported")}</p>
    </section>
  );
}

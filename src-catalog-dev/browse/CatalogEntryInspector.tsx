import type { CatalogDevBrowseDetail, CatalogDevBrowseField } from "../../src/types";

interface Props {
  detail: CatalogDevBrowseDetail | null;
  loading: boolean;
  error: string;
}

function LocalizedBlock({
  localized,
}: {
  localized: CatalogDevBrowseDetail["localized"];
}) {
  const fields = Object.keys(localized);
  if (fields.length === 0) {
    return null;
  }
  return (
    <section className="catalog-dev-detail-section">
      <h3>Localized fields</h3>
      {fields.map((field) => (
        <div key={field} className="catalog-dev-localized-field">
          <h4>{field}</h4>
          <dl className="catalog-dev-field-list">
            {Object.entries(localized[field] ?? {}).map(([locale, value]) => (
              <div key={`${field}-${locale}`}>
                <dt>{locale}</dt>
                <dd className={value ? undefined : "catalog-dev-muted"}>
                  {value || "—"}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

function FieldList({ fields }: { fields: CatalogDevBrowseField[] }) {
  if (fields.length === 0) {
    return <p className="catalog-dev-muted">No fields.</p>;
  }
  return (
    <dl className="catalog-dev-field-list">
      {fields.map((field) => (
        <div key={field.key}>
          <dt>{field.label}</dt>
          <dd className="catalog-dev-pre-wrap">{field.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CatalogEntryInspector({ detail, loading, error }: Props) {
  if (loading) {
    return <p className="catalog-dev-muted">Loading entry…</p>;
  }
  if (error) {
    return <p className="catalog-dev-error">{error}</p>;
  }
  if (!detail) {
    return <p className="catalog-dev-muted">Select an entry to inspect catalog fields.</p>;
  }

  return (
    <article className="catalog-dev-inspector">
      <header className="catalog-dev-inspector-header">
        <h2>{detail.displayName}</h2>
        <p className="catalog-dev-muted">
          {detail.domain} · {detail.entryId}
        </p>
      </header>
      <section className="catalog-dev-detail-section">
        <h3>Fields</h3>
        <FieldList fields={detail.fields} />
      </section>
      <LocalizedBlock localized={detail.localized} />
    </article>
  );
}

export function PipelineStatLink({
  label,
  count,
  onOpen,
}: {
  label: string;
  count: number;
  onOpen?: () => void;
}) {
  if (count <= 0) {
    return (
      <div>
        <dt>{label}</dt>
        <dd>{count}</dd>
      </div>
    );
  }

  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <button
          type="button"
          className="catalog-dev-pipeline-stat-link"
          onClick={onOpen}
          disabled={!onOpen}
        >
          {count}
        </button>
      </dd>
    </div>
  );
}

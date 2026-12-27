export const pageSize = 6;
export function Pagination({
  label,
  page,
  total,
  setPage,
}: {
  label: string;
  page: number;
  total: number;
  setPage: (page: number) => void;
}) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  return (
    <nav className="pagination" aria-label={`${label} pagination`}>
      <button
        type="button"
        className="button soft"
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        Previous
      </button>
      <span aria-live="polite">
        Page {page} of {pages}
      </span>
      <button
        type="button"
        className="button soft"
        disabled={page >= pages}
        onClick={() => setPage(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}

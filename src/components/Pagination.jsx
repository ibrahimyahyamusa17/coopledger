
function Pagination({
  currentPage,
  totalItems,
  itemsPerPage = 10,
  onPageChange,
}) {
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  if (totalItems <= itemsPerPage) return null;

  const startRecord = (currentPage - 1) * itemsPerPage + 1;
  const endRecord = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <div className="pagination">
      <p className="pagination-info">
        Showing {startRecord}–{endRecord} of {totalItems} records
      </p>

      <div className="pagination-controls">
        <button
          type="button"
          className="btn-secondary"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          Previous
        </button>

        <span className="pagination-page">
          Page {currentPage} of {totalPages}
        </span>

        <button
          type="button"
          className="btn-secondary"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}

export default Pagination;

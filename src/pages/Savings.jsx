import { useEffect, useState } from "react";
import { supabase } from "../../supabase";
import Modal from "../components/SharedModal.jsx";
import Pagination from "../components/Pagination.jsx";

function Savings() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [processingId, setProcessingId] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [stats, setStats] = useState({
    totalSavings: 0,
    totalContributions: 0,
    totalWithdrawals: 0,
    pendingRequests: 0,
  });

  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [reviewDecision, setReviewDecision] = useState("");
  const [paymentReference, setPaymentReference] = useState("");

  const [noticeModal, setNoticeModal] = useState({
    isOpen: false,
    title: "",
    message: "",
  });

  useEffect(() => {
    fetchSavingsData();
  }, []);

  async function fetchSavingsData() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("savings_transactions")
      .select(
        `
        id,
        transaction_type,
        amount,
        transaction_date,
        status,
        description,
        reference,
        payment_reference,
        members (
          full_name,
          membership_id,
          ippis_number
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    const records = data || [];

    const contributions = records
      .filter(
        (item) =>
          item.transaction_type === "contribution" &&
          item.status === "completed",
      )
      .reduce((sum, item) => sum + Number(item.amount), 0);

    const withdrawals = records
      .filter(
        (item) =>
          item.transaction_type === "withdrawal" && item.status === "completed",
      )
      .reduce((sum, item) => sum + Number(item.amount), 0);

    setTransactions(records);
    setCurrentPage(1);

    setStats({
      totalSavings: contributions - withdrawals,
      totalContributions: contributions,
      totalWithdrawals: withdrawals,
      pendingRequests: records.filter((item) => item.status === "pending")
        .length,
    });

    setLoading(false);
  }

  const totalPages = Math.ceil(transactions.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedTransactions = transactions.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  function openReviewModal(transaction, decision) {
    setSelectedTransaction(transaction);
    setReviewDecision(decision);
    setActionError("");
  }

  async function submitReview() {
    if (!selectedTransaction || !reviewDecision) return;

    setProcessingId(selectedTransaction.id);
    setActionError("");

    const { error } = await supabase.rpc("review_savings_request", {
      p_transaction_id: selectedTransaction.id,
      p_decision: reviewDecision,
    });

    if (error) {
      setActionError(error.message);
      setProcessingId(null);
      return;
    }

    const decisionText =
      reviewDecision === "approved" ? "approved" : "rejected";

    setSelectedTransaction(null);
    setReviewDecision("");
    setProcessingId(null);

    await fetchSavingsData();

    setNoticeModal({
      isOpen: true,
      title: "Request Updated",
      message: `The savings request has been ${decisionText} successfully.`,
    });
  }

  function openWithdrawalModal(transaction) {
    setSelectedTransaction(transaction);
    setPaymentReference("");
    setActionError("");
  }

  async function submitWithdrawalPayment() {
    if (!selectedTransaction) return;

    setProcessingId(selectedTransaction.id);
    setActionError("");

    const { error } = await supabase.rpc("confirm_savings_withdrawal_payment", {
      p_transaction_id: selectedTransaction.id,
      p_payment_reference: paymentReference.trim() || null,
    });

    if (error) {
      setActionError(error.message);
      setProcessingId(null);
      return;
    }

    setSelectedTransaction(null);
    setPaymentReference("");
    setProcessingId(null);

    await fetchSavingsData();

    setNoticeModal({
      isOpen: true,
      title: "Withdrawal Confirmed",
      message: "The withdrawal payment has been confirmed successfully.",
    });
  }

  function closeActionModal() {
    if (processingId) return;

    setSelectedTransaction(null);
    setReviewDecision("");
    setPaymentReference("");
    setActionError("");
  }

  function closeNoticeModal() {
    setNoticeModal({
      isOpen: false,
      title: "",
      message: "",
    });
  }

  function formatCurrency(amount) {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 2,
    }).format(amount);
  }

  return (
    <div className="dashboard-page savings-page">
      {/* PAGE HEADER */}
      <div className="page-header">
        <div>
          <h1>Savings Management</h1>
          <p>Manage member contributions, withdrawals and savings balances.</p>
        </div>
      </div>

      {/* SAVINGS SUMMARY */}
      <div className="stats-grid savings-stats-grid">
        <div className="stat-card">
          <h3>Total Savings</h3>
          <h2>{formatCurrency(stats.totalSavings)}</h2>
        </div>

        <div className="stat-card">
          <h3>Total Contributions</h3>
          <h2>{formatCurrency(stats.totalContributions)}</h2>
        </div>

        <div className="stat-card">
          <h3>Total Withdrawals</h3>
          <h2>{formatCurrency(stats.totalWithdrawals)}</h2>
        </div>

        <div className="stat-card">
          <h3>Pending Requests</h3>
          <h2>{stats.pendingRequests}</h2>
        </div>
      </div>

      {/* SAVINGS TRANSACTIONS */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Savings Transactions</h2>
            <p>View and manage member savings transactions.</p>
          </div>

          <div className="section-actions">
            <button type="button" onClick={fetchSavingsData} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh Transactions"}
            </button>
          </div>
        </div>

        {loading && <p>Loading savings transactions...</p>}

        {error && (
          <p className="error-message">Error loading savings: {error}</p>
        )}

        {!loading && !error && (
          <>
            <div className="table-container">
              <table className="members-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Membership ID</th>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan="7">No savings transactions found.</td>
                    </tr>
                  ) : (
                    paginatedTransactions.map((item) => (
                      <tr key={item.id}>
                        <td>{item.members?.full_name || "Unknown"}</td>
                        <td>{item.members?.membership_id || "—"}</td>
                        <td>{item.transaction_type}</td>
                        <td>{formatCurrency(Number(item.amount))}</td>
                        <td>{item.transaction_date}</td>
                        <td>
                          <span className={`status-badge ${item.status}`}>
                            {item.status}
                          </span>
                        </td>

                        <td>
                          {processingId === item.id ? (
                            <span>Processing...</span>
                          ) : item.status === "pending" ? (
                            <div className="section-actions savings-action-buttons">
                              <button
                                type="button"
                                className="btn-primary"
                                onClick={() =>
                                  openReviewModal(item, "approved")
                                }
                              >
                                Approve
                              </button>

                              <button
                                type="button"
                                className="btn-danger"
                                onClick={() =>
                                  openReviewModal(item, "rejected")
                                }
                              >
                                Reject
                              </button>
                            </div>
                          ) : item.transaction_type === "withdrawal" &&
                            item.status === "approved" ? (
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => openWithdrawalModal(item)}
                            >
                              Confirm Payment
                            </button>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={currentPage}
              totalItems={transactions.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </section>

      {/* APPROVE / REJECT MODAL */}
      <Modal
        isOpen={!!selectedTransaction && !!reviewDecision}
        onClose={closeActionModal}
        title={
          reviewDecision === "approved"
            ? "Approve Savings Request"
            : "Reject Savings Request"
        }
      >
        {selectedTransaction && (
          <div className="savings-modal-content">
            <div className="savings-request-details">
              <p>
                <strong>Member:</strong>{" "}
                {selectedTransaction.members?.full_name || "Unknown"}
              </p>

              <p>
                <strong>Membership ID:</strong>{" "}
                {selectedTransaction.members?.membership_id || "—"}
              </p>

              <p>
                <strong>Request Type:</strong>{" "}
                {selectedTransaction.transaction_type}
              </p>

              <p>
                <strong>Amount:</strong>{" "}
                {formatCurrency(Number(selectedTransaction.amount))}
              </p>
            </div>

            <p>
              {reviewDecision === "approved"
                ? "Are you sure you want to approve this savings request?"
                : "Are you sure you want to reject this savings request?"}
            </p>

            {actionError && <p className="error-message">{actionError}</p>}

            <div className="modal-actions">
              <button
                type="button"
                onClick={closeActionModal}
                disabled={!!processingId}
              >
                Cancel
              </button>

              <button
                type="button"
                className={
                  reviewDecision === "approved" ? "btn-primary" : "btn-danger"
                }
                onClick={submitReview}
                disabled={!!processingId}
              >
                {processingId
                  ? "Processing..."
                  : reviewDecision === "approved"
                    ? "Confirm Approval"
                    : "Confirm Rejection"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* WITHDRAWAL PAYMENT MODAL */}
      <Modal
        isOpen={
          !!selectedTransaction &&
          selectedTransaction.transaction_type === "withdrawal" &&
          !reviewDecision
        }
        onClose={closeActionModal}
        title="Confirm Withdrawal Payment"
      >
        {selectedTransaction && (
          <div className="savings-modal-content">
            <div className="savings-request-details">
              <p>
                <strong>Member:</strong>{" "}
                {selectedTransaction.members?.full_name || "Unknown"}
              </p>

              <p>
                <strong>Membership ID:</strong>{" "}
                {selectedTransaction.members?.membership_id || "—"}
              </p>

              <p>
                <strong>Withdrawal Amount:</strong>{" "}
                {formatCurrency(Number(selectedTransaction.amount))}
              </p>
            </div>

            <div className="form-group">
              <label htmlFor="savings-payment-reference">
                Payment Reference (Optional)
              </label>

              <input
                id="savings-payment-reference"
                type="text"
                value={paymentReference}
                onChange={(e) => setPaymentReference(e.target.value)}
                placeholder="Enter payment reference"
              />
            </div>

            <p>Confirm that this withdrawal has been paid to the member.</p>

            {actionError && <p className="error-message">{actionError}</p>}

            <div className="modal-actions">
              <button
                type="button"
                onClick={closeActionModal}
                disabled={!!processingId}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-primary"
                onClick={submitWithdrawalPayment}
                disabled={!!processingId}
              >
                {processingId ? "Processing..." : "Confirm Payment"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* SUCCESS NOTICE MODAL */}
      <Modal
        isOpen={noticeModal.isOpen}
        onClose={closeNoticeModal}
        title={noticeModal.title}
      >
        <div className="savings-modal-content">
          <p>{noticeModal.message}</p>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={closeNoticeModal}
            >
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default Savings;

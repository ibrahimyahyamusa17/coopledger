import { useEffect, useState } from "react";
import { supabase } from "../../supabase";
import Modal from "../components/SharedModal.jsx";
import Pagination from "../components/Pagination.jsx";
import "./Loans.css";

function Loans() {
  const [requests, setRequests] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [processingId, setProcessingId] = useState(null);

  // Independent pagination for each table
  const [requestPage, setRequestPage] = useState(1);
  const [loanPage, setLoanPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const itemsPerPage = 10;

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [modalType, setModalType] = useState("");
  const [disbursementRequest, setDisbursementRequest] = useState(null);

  const [approvedAmount, setApprovedAmount] = useState("");
  const [repaymentMonths, setRepaymentMonths] = useState("");

  const [repaymentLoan, setRepaymentLoan] = useState(null);
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [repaymentDate, setRepaymentDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [repaymentReference, setRepaymentReference] = useState("");

  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historySort, setHistorySort] = useState("newest");

  const [noticeModal, setNoticeModal] = useState({
    isOpen: false,
    title: "",
    message: "",
  });

  const [stats, setStats] = useState({
    totalDisbursed: 0,
    totalRepaid: 0,
    outstandingBalance: 0,
    pendingRequests: 0,
  });

  useEffect(() => {
    fetchLoansData();
  }, []);

  async function fetchLoansData() {
    setLoading(true);
    setError("");

    const [requestsResult, loansResult] = await Promise.all([
      supabase
        .from("loan_requests")
        .select(
          `
          id,
          requested_amount,
          approved_amount,
          repayment_months,
          reason,
          status,
          created_at,
          members (
            full_name,
            membership_id,
            ippis_number
          )
        `,
        )
        .in("status", ["pending", "approved"])
        .order("created_at", { ascending: false }),

      supabase
        .from("loans")
        .select(
          `
          id,
          requested_amount,
          approved_amount,
          repayment_months,
          status,
          disbursed_at,
          members (
            full_name,
            membership_id,
            ippis_number
          ),
          loan_repayments (
            id,
            amount,
            payment_date,
            payroll_period,
            reference
          )
        `,
        )
        .order("created_at", { ascending: false }),
    ]);

    if (requestsResult.error || loansResult.error) {
      setError(requestsResult.error?.message || loansResult.error?.message);
      setLoading(false);
      return;
    }

    const requestRecords = requestsResult.data || [];
    const loanRecords = loansResult.data || [];

    const totalDisbursed = loanRecords.reduce(
      (sum, loan) => sum + Number(loan.approved_amount || 0),
      0,
    );

    const totalRepaid = loanRecords.reduce(
      (sum, loan) =>
        sum +
        (loan.loan_repayments || []).reduce(
          (repaymentSum, repayment) => repaymentSum + Number(repayment.amount),
          0,
        ),
      0,
    );

    const outstandingBalance = loanRecords.reduce((sum, loan) => {
      const repaid = (loan.loan_repayments || []).reduce(
        (repaymentSum, repayment) => repaymentSum + Number(repayment.amount),
        0,
      );

      return sum + Math.max(0, Number(loan.approved_amount || 0) - repaid);
    }, 0);

    setRequests(requestRecords);
    setLoans(loanRecords);

    setRequestPage(1);
    setLoanPage(1);
    setHistoryPage(1);

    setStats({
      totalDisbursed,
      totalRepaid,
      outstandingBalance,
      pendingRequests: requestRecords.filter(
        (item) => item.status === "pending",
      ).length,
    });

    setLoading(false);
  }

  async function submitReview() {
    if (!selectedRequest || !modalType) return;

    let amount = null;
    let months = null;

    if (modalType === "approved") {
      amount = Number(approvedAmount);
      months = Number(repaymentMonths);

      if (!Number.isFinite(amount) || amount <= 0) {
        setActionError("Enter a valid approved amount.");
        return;
      }

      if (amount > Number(selectedRequest.requested_amount)) {
        setActionError("Approved amount cannot exceed the requested amount.");
        return;
      }

      if (!Number.isInteger(months) || months <= 0) {
        setActionError("Enter a valid repayment period.");
        return;
      }
    }

    setProcessingId(selectedRequest.id);
    setActionError("");

    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      setActionError("Unable to verify the administrator account.");
      setProcessingId(null);
      return;
    }

    const { error } = await supabase
      .from("loan_requests")
      .update({
        status: modalType,
        approved_amount: amount,
        repayment_months: months,
        reviewed_by: userData.user.id,
        reviewed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", selectedRequest.id)
      .eq("status", "pending");

    if (error) {
      setActionError(error.message);
      setProcessingId(null);
      return;
    }

    const decision = modalType;

    setSelectedRequest(null);
    setModalType("");
    setApprovedAmount("");
    setRepaymentMonths("");
    setProcessingId(null);

    await fetchLoansData();

    setNoticeModal({
      isOpen: true,
      title:
        decision === "approved"
          ? "Loan Request Approved"
          : "Loan Request Rejected",
      message:
        decision === "approved"
          ? "The loan request has been approved successfully."
          : "The loan request has been rejected successfully.",
    });
  }

  async function disburseLoan(requestId) {
    setProcessingId(requestId);
    setActionError("");

    const { error } = await supabase.rpc("disburse_approved_loan", {
      p_request_id: requestId,
    });

    if (error) {
      setActionError(error.message);
      setProcessingId(null);
      return false;
    }

    setDisbursementRequest(null);
    setProcessingId(null);

    await fetchLoansData();

    setNoticeModal({
      isOpen: true,
      title: "Loan Disbursed",
      message: "The approved loan has been disbursed successfully.",
    });

    return true;
  }

  async function submitRepayment() {
    if (!repaymentLoan) return;

    const amount = Number(repaymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setActionError("Enter a valid repayment amount.");
      return;
    }

    if (!repaymentDate) {
      setActionError("Select a payment date.");
      return;
    }

    if (amount > repaymentLoan.currentOutstanding) {
      setActionError("Repayment cannot exceed the outstanding balance.");
      return;
    }

    setProcessingId(repaymentLoan.id);
    setActionError("");

    const { error } = await supabase.rpc("record_direct_loan_repayment", {
      p_loan_id: repaymentLoan.id,
      p_amount: amount,
      p_payment_date: repaymentDate,
      p_reference: repaymentReference.trim() || null,
    });

    if (error) {
      setActionError(error.message);
      setProcessingId(null);
      return;
    }

    setRepaymentLoan(null);
    setRepaymentAmount("");
    setRepaymentReference("");
    setProcessingId(null);

    await fetchLoansData();

    setNoticeModal({
      isOpen: true,
      title: "Repayment Recorded",
      message: "The loan repayment has been recorded successfully.",
    });
  }

  function openReviewModal(request, decision) {
    setSelectedRequest(request);
    setModalType(decision);
    setActionError("");

    setApprovedAmount(
      decision === "approved" ? String(request.requested_amount) : "",
    );

    setRepaymentMonths("");
  }

  function closeReviewModal() {
    if (processingId) return;

    setSelectedRequest(null);
    setModalType("");
    setApprovedAmount("");
    setRepaymentMonths("");
    setActionError("");
  }

  function openDisbursementModal(request) {
    setDisbursementRequest(request);
    setActionError("");
  }

  function closeDisbursementModal() {
    if (processingId) return;

    setDisbursementRequest(null);
    setActionError("");
  }

  function openRepaymentModal(loan, repaid, outstanding) {
    setRepaymentLoan({
      ...loan,
      currentRepaid: repaid,
      currentOutstanding: outstanding,
    });

    setRepaymentAmount("");
    setRepaymentDate(new Date().toISOString().split("T")[0]);
    setRepaymentReference("");
    setActionError("");
  }

  function closeRepaymentModal() {
    if (processingId) return;

    setRepaymentLoan(null);
    setRepaymentAmount("");
    setRepaymentReference("");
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

  const repaymentHistory = loans
    .flatMap((loan) =>
      (loan.loan_repayments || []).map((repayment) => ({
        ...repayment,
        member: loan.members,
      })),
    )
    .sort((a, b) => new Date(b.payment_date) - new Date(a.payment_date));

  const filteredRepaymentHistory = repaymentHistory
    .filter((repayment) => {
      const search = historySearch.toLowerCase().trim();

      const matchesSearch =
        (repayment.member?.full_name || "").toLowerCase().includes(search) ||
        (repayment.member?.membership_id || "")
          .toLowerCase()
          .includes(search) ||
        (repayment.member?.ippis_number || "").toLowerCase().includes(search);

      const isPayroll = Boolean(repayment.payroll_period);

      const matchesFilter =
        historyFilter === "all" ||
        (historyFilter === "payroll" && isPayroll) ||
        (historyFilter === "manual" && !isPayroll);

      return matchesSearch && matchesFilter;
    })
    .sort((a, b) => {
      const difference = new Date(b.payment_date) - new Date(a.payment_date);

      return historySort === "newest" ? difference : -difference;
    });

  // Paginated records for each table
  const paginatedRequests = requests.slice(
    (requestPage - 1) * itemsPerPage,
    requestPage * itemsPerPage,
  );

  const activeLoans = loans.filter((loan) => {
    const repaid = (loan.loan_repayments || []).reduce(
      (sum, repayment) => sum + Number(repayment.amount),
      0,
    );

    const outstanding = Math.max(0, Number(loan.approved_amount) - repaid);

    return outstanding > 0;
  });

  const paginatedLoans = activeLoans.slice(
    (loanPage - 1) * itemsPerPage,
    loanPage * itemsPerPage,
  );

  const paginatedRepaymentHistory = filteredRepaymentHistory.slice(
    (historyPage - 1) * itemsPerPage,
    historyPage * itemsPerPage,
  );

  return (
    <div className="dashboard-page loans-page">
      {/* PAGE HEADER */}
      <div className="page-header">
        <div>
          <h1>Loans Management</h1>
          <p>
            Manage member loan requests, approvals, disbursements and
            repayments.
          </p>
        </div>
      </div>

      {/* LOAN SUMMARY */}
      <div className="stats-grid">
        <div className="stat-card">
          <h3>Total Disbursed</h3>
          <h2>{formatCurrency(stats.totalDisbursed)}</h2>
        </div>

        <div className="stat-card">
          <h3>Total Repaid</h3>
          <h2>{formatCurrency(stats.totalRepaid)}</h2>
        </div>

        <div className="stat-card">
          <h3>Outstanding Balance</h3>
          <h2>{formatCurrency(stats.outstandingBalance)}</h2>
        </div>

        <div className="stat-card">
          <h3>Pending Requests</h3>
          <h2>{stats.pendingRequests}</h2>
        </div>
      </div>

      {error && <p className="error-message">Error loading loans: {error}</p>}

      {/* LOAN REQUESTS */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Loan Requests</h2>
            <p>Review pending requests and manage approved loans.</p>
          </div>

          <div className="section-actions">
            <button type="button" onClick={fetchLoansData} disabled={loading}>
              {loading ? "Refreshing..." : "Refresh Loans"}
            </button>
          </div>
        </div>

        {loading && <p>Loading loan records...</p>}

        {!loading && !error && (
          <>
            <div className="table-container">
              <table className="members-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Membership ID</th>
                    <th>IPPIS Number</th>
                    <th>Requested Amount</th>
                    <th>Approved Amount</th>
                    <th>Repayment Period</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {requests.length === 0 ? (
                    <tr>
                      <td colSpan="9">No loan requests found.</td>
                    </tr>
                  ) : (
                    paginatedRequests.map((item) => (
                      <tr key={item.id}>
                        <td>{item.members?.full_name || "Unknown"}</td>
                        <td>{item.members?.membership_id || "—"}</td>
                        <td>{item.members?.ippis_number || "—"}</td>
                        <td>{formatCurrency(item.requested_amount)}</td>
                        <td>
                          {item.approved_amount
                            ? formatCurrency(item.approved_amount)
                            : "—"}
                        </td>
                        <td>
                          {item.repayment_months
                            ? `${item.repayment_months} months`
                            : "—"}
                        </td>
                        <td>{item.reason || "—"}</td>
                        <td>
                          <span className={`status-badge ${item.status}`}>
                            {item.status}
                          </span>
                        </td>

                        <td>
                          {processingId === item.id ? (
                            <span>Processing...</span>
                          ) : item.status === "pending" ? (
                            <div className="section-actions loans-action-buttons">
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
                          ) : item.status === "approved" ? (
                            <button
                              type="button"
                              className="btn-primary"
                              onClick={() => openDisbursementModal(item)}
                            >
                              Disburse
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
              currentPage={requestPage}
              totalItems={requests.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setRequestPage}
            />
          </>
        )}
      </section>

      {/* LOAN RECORDS */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Loan Records</h2>
            <p>View disbursed loans, repayments and outstanding balances.</p>
          </div>
        </div>

        {!loading && !error && (
          <>
            <div className="table-container">
              <table className="members-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Membership ID</th>
                    <th>IPPIS Number</th>
                    <th>Approved Amount</th>
                    <th>Total Repaid</th>
                    <th>Outstanding</th>
                    <th>Repayment Period</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {activeLoans.length === 0 ? (
                    <tr>
                      <td colSpan="9">No disbursed loans found.</td>
                    </tr>
                  ) : (
                    paginatedLoans.map((loan) => {
                      const repaid = (loan.loan_repayments || []).reduce(
                        (sum, repayment) => sum + Number(repayment.amount),
                        0,
                      );

                      const outstanding = Math.max(
                        0,
                        Number(loan.approved_amount) - repaid,
                      );

                      return (
                        <tr key={loan.id}>
                          <td>{loan.members?.full_name || "Unknown"}</td>
                          <td>{loan.members?.membership_id || "—"}</td>
                          <td>{loan.members?.ippis_number || "—"}</td>
                          <td>{formatCurrency(loan.approved_amount)}</td>
                          <td>{formatCurrency(repaid)}</td>
                          <td>{formatCurrency(outstanding)}</td>
                          <td>{loan.repayment_months} months</td>
                          <td>
                            <span className={`status-badge ${loan.status}`}>
                              {loan.status}
                            </span>
                          </td>

                          <td>
                            {["disbursed", "repaying"].includes(loan.status) &&
                              outstanding > 0 && (
                                <button
                                  type="button"
                                  className="btn-primary"
                                  onClick={() =>
                                    openRepaymentModal(
                                      loan,
                                      repaid,
                                      outstanding,
                                    )
                                  }
                                >
                                  Record Repayment
                                </button>
                              )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={loanPage}
              totalItems={activeLoans.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setLoanPage}
            />
          </>
        )}
      </section>

      {/* REPAYMENT HISTORY */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Loan Repayment History</h2>
            <p>Search, filter and review all recorded loan repayments.</p>
          </div>

          <div className="section-actions loan-history-controls">
            <input
              type="text"
              placeholder="Search member, Membership ID or IPPIS..."
              value={historySearch}
              onChange={(e) => {
                setHistorySearch(e.target.value);
                setHistoryPage(1);
              }}
            />

            <select
              value={historyFilter}
              onChange={(e) => {
                setHistoryFilter(e.target.value);
                setHistoryPage(1);
              }}
            >
              <option value="all">All Payments</option>
              <option value="payroll">Payroll</option>
              <option value="manual">Manual</option>
            </select>

            <select
              value={historySort}
              onChange={(e) => {
                setHistorySort(e.target.value);
                setHistoryPage(1);
              }}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
        </div>

        {!loading && !error && (
          <>
            <div className="table-container">
              <table className="members-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Membership ID</th>
                    <th>IPPIS Number</th>
                    <th>Amount</th>
                    <th>Payment Date</th>
                    <th>Payroll Period</th>
                    <th>Reference</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredRepaymentHistory.length === 0 ? (
                    <tr>
                      <td colSpan="7">No matching repayment records found.</td>
                    </tr>
                  ) : (
                    paginatedRepaymentHistory.map((repayment) => (
                      <tr key={repayment.id}>
                        <td>{repayment.member?.full_name || "Unknown"}</td>
                        <td>{repayment.member?.membership_id || "—"}</td>
                        <td>{repayment.member?.ippis_number || "—"}</td>
                        <td>{formatCurrency(repayment.amount)}</td>
                        <td>{repayment.payment_date || "—"}</td>
                        <td>{repayment.payroll_period || "Manual"}</td>
                        <td>{repayment.reference || "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={historyPage}
              totalItems={filteredRepaymentHistory.length}
              itemsPerPage={itemsPerPage}
              onPageChange={setHistoryPage}
            />
          </>
        )}
      </section>

      {/* APPROVE / REJECT LOAN MODAL */}
      <Modal
        isOpen={!!selectedRequest}
        onClose={closeReviewModal}
        title={
          modalType === "approved"
            ? "Approve Loan Request"
            : "Reject Loan Request"
        }
      >
        {selectedRequest && (
          <div className="loan-approval-form">
            <p>
              <strong>Member:</strong>{" "}
              {selectedRequest.members?.full_name || "Unknown"}
            </p>

            <p>
              <strong>Requested Amount:</strong>{" "}
              {formatCurrency(selectedRequest.requested_amount)}
            </p>

            {modalType === "approved" ? (
              <>
                <div className="form-group">
                  <label>Approved Amount (₦)</label>
                  <input
                    type="number"
                    min="1"
                    value={approvedAmount}
                    onChange={(e) => setApprovedAmount(e.target.value)}
                    placeholder="Enter approved amount"
                  />
                </div>

                <div className="form-group">
                  <label>Repayment Period (Months)</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={repaymentMonths}
                    onChange={(e) => setRepaymentMonths(e.target.value)}
                    placeholder="Enter repayment months"
                  />
                </div>

                <div className="monthly-repayment-preview">
                  <span>Estimated Monthly Repayment</span>
                  <strong>
                    {Number(approvedAmount) > 0 && Number(repaymentMonths) > 0
                      ? formatCurrency(
                          Number(approvedAmount) / Number(repaymentMonths),
                        )
                      : formatCurrency(0)}
                  </strong>
                </div>
              </>
            ) : (
              <p>Are you sure you want to reject this loan request?</p>
            )}

            {actionError && <p className="error-message">{actionError}</p>}

            <div className="modal-actions">
              <button
                type="button"
                onClick={closeReviewModal}
                disabled={!!processingId}
              >
                Cancel
              </button>

              <button
                type="button"
                className={
                  modalType === "approved" ? "btn-primary" : "btn-danger"
                }
                onClick={submitReview}
                disabled={!!processingId}
              >
                {processingId
                  ? "Processing..."
                  : modalType === "approved"
                    ? "Approve Loan"
                    : "Reject Loan"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* LOAN DISBURSEMENT MODAL */}
      <Modal
        isOpen={!!disbursementRequest}
        onClose={closeDisbursementModal}
        title="Confirm Loan Disbursement"
      >
        {disbursementRequest && (
          <div className="loan-approval-form">
            <p>
              <strong>Member:</strong>{" "}
              {disbursementRequest.members?.full_name || "Unknown"}
            </p>

            <p>
              <strong>Approved Amount:</strong>{" "}
              {formatCurrency(disbursementRequest.approved_amount)}
            </p>

            <p>Are you sure you want to disburse this loan?</p>

            {actionError && <p className="error-message">{actionError}</p>}

            <div className="modal-actions">
              <button
                type="button"
                onClick={closeDisbursementModal}
                disabled={!!processingId}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-primary"
                disabled={processingId === disbursementRequest.id}
                onClick={() => disburseLoan(disbursementRequest.id)}
              >
                {processingId === disbursementRequest.id
                  ? "Processing..."
                  : "Confirm Disbursement"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MANUAL REPAYMENT MODAL */}
      <Modal
        isOpen={!!repaymentLoan}
        onClose={closeRepaymentModal}
        title="Record Loan Repayment"
      >
        {repaymentLoan && (
          <div className="loan-approval-form">
            <p>
              <strong>Member:</strong>{" "}
              {repaymentLoan.members?.full_name || "Unknown"}
            </p>

            <p>
              <strong>IPPIS Number:</strong>{" "}
              {repaymentLoan.members?.ippis_number || "—"}
            </p>

            <p>
              <strong>Approved Loan:</strong>{" "}
              {formatCurrency(repaymentLoan.approved_amount)}
            </p>

            <p>
              <strong>Total Repaid:</strong>{" "}
              {formatCurrency(repaymentLoan.currentRepaid)}
            </p>

            <p>
              <strong>Outstanding Balance:</strong>{" "}
              {formatCurrency(repaymentLoan.currentOutstanding)}
            </p>

            <div className="form-group">
              <label>Repayment Amount (₦)</label>
              <input
                type="number"
                min="1"
                max={repaymentLoan.currentOutstanding}
                value={repaymentAmount}
                onChange={(e) => setRepaymentAmount(e.target.value)}
                placeholder="Enter repayment amount"
              />
            </div>

            <div className="form-group">
              <label>Payment Date</label>
              <input
                type="date"
                value={repaymentDate}
                onChange={(e) => setRepaymentDate(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>Payment Reference (Optional)</label>
              <input
                type="text"
                value={repaymentReference}
                onChange={(e) => setRepaymentReference(e.target.value)}
                placeholder="Enter payment reference"
              />
            </div>

            {actionError && <p className="error-message">{actionError}</p>}

            <div className="modal-actions">
              <button
                type="button"
                onClick={closeRepaymentModal}
                disabled={!!processingId}
              >
                Cancel
              </button>

              <button
                type="button"
                className="btn-primary"
                onClick={submitRepayment}
                disabled={processingId === repaymentLoan.id}
              >
                {processingId === repaymentLoan.id
                  ? "Processing..."
                  : "Save Repayment"}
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
        <div className="loan-approval-form">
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

export default Loans;

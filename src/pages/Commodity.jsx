import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../supabase";
import Modal from "../components/SharedModal.jsx";
import Pagination from "../components/Pagination.jsx";

function Commodity() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recordsSearch, setRecordsSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");

  const [historyFilter, setHistoryFilter] = useState("all");
  const [historySort, setHistorySort] = useState("newest");

  // Independent pagination for each table
  const [requestPage, setRequestPage] = useState(1);
  const [recordsPage, setRecordsPage] = useState(1);
  const [historyPage, setHistoryPage] = useState(1);
  const itemsPerPage = 10;

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [modalType, setModalType] = useState("");

  const [approvedQuantity, setApprovedQuantity] = useState("");
  const [approvedPrice, setApprovedPrice] = useState("");
  const [repaymentMonths, setRepaymentMonths] = useState("");

  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [repaymentDate, setRepaymentDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [repaymentReference, setRepaymentReference] = useState("");

  const [processing, setProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  async function fetchCommodityData() {
    setLoading(true);

    const { data, error } = await supabase
      .from("commodity_requests")
      .select(
        `
        *,
        members (
          full_name,
          membership_id,
          ippis_number
        ),
        commodity_repayments (
          id,
          amount,
          payment_date,
          payroll_period,
          reference
        )
      `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading commodity requests:", error.message);
      setErrorMessage("Unable to load commodity requests.");
    } else {
      setRequests(data || []);
      setRequestPage(1);
      setRecordsPage(1);
      setHistoryPage(1);
    }

    setLoading(false);
  }

  useEffect(() => {
    fetchCommodityData();
  }, []);

  const getTotalRepaid = (request) =>
    (request.commodity_repayments || []).reduce(
      (total, repayment) => total + Number(repayment.amount || 0),
      0,
    );

  const getOutstanding = (request) =>
    Math.max(Number(request.total_cost || 0) - getTotalRepaid(request), 0);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 2,
    }).format(Number(amount || 0));

  const formatDate = (date) =>
    date ? new Date(date + "T00:00:00").toLocaleDateString("en-NG") : "-";

  const filteredRequests = useMemo(() => {
    return requests.filter((request) =>
      ["pending", "approved"].includes(request.status),
    );
  }, [requests]);

  const filteredRecords = useMemo(() => {
    return requests.filter((request) => {
      const member = request.members || {};
      const searchText = [
        member.full_name,
        member.membership_id,
        member.ippis_number,
        request.requested_commodity,
      ]
        .join(" ")
        .toLowerCase();

      return (
        ["issued", "repaying", "completed"].includes(request.status) &&
        searchText.includes(recordsSearch.toLowerCase())
      );
    });
  }, [requests, recordsSearch]);

  const pendingRequests = requests.filter(
    (request) => request.status === "pending",
  );

  const approvedRequests = requests.filter(
    (request) => request.status === "approved",
  );

  const issuedRequests = requests.filter((request) =>
    ["issued", "repaying"].includes(request.status),
  );

  const totalOutstanding = requests.reduce(
    (total, request) => total + getOutstanding(request),
    0,
  );

  const totalRepaid = requests.reduce(
    (total, request) => total + getTotalRepaid(request),
    0,
  );

  // Build repayment history
  const repaymentHistory = useMemo(() => {
    return requests.flatMap((request) =>
      (request.commodity_repayments || []).map((repayment) => ({
        ...repayment,
        member: request.members,
        requested_commodity: request.requested_commodity,
      })),
    );
  }, [requests]);

  // Search, filter and sort repayment history
  const filteredRepaymentHistory = useMemo(() => {
    return repaymentHistory
      .filter((repayment) => {
        const searchText = [
          repayment.member?.full_name,
          repayment.member?.membership_id,
          repayment.member?.ippis_number,
          repayment.requested_commodity,
          repayment.reference,
          repayment.payroll_period,
        ]
          .join(" ")
          .toLowerCase();

        const matchesSearch = searchText.includes(historySearch.toLowerCase());

        const isPayroll = Boolean(repayment.payroll_period);

        const matchesFilter =
          historyFilter === "all" ||
          (historyFilter === "payroll" && isPayroll) ||
          (historyFilter === "manual" && !isPayroll);

        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => {
        const dateA = new Date(a.payment_date);
        const dateB = new Date(b.payment_date);

        return historySort === "newest" ? dateB - dateA : dateA - dateB;
      });
  }, [repaymentHistory, historySearch, historyFilter, historySort]);

  // Paginated data for each table
  const paginatedRequests = filteredRequests.slice(
    (requestPage - 1) * itemsPerPage,
    requestPage * itemsPerPage,
  );

  const paginatedRecords = filteredRecords.slice(
    (recordsPage - 1) * itemsPerPage,
    recordsPage * itemsPerPage,
  );

  const paginatedRepaymentHistory = filteredRepaymentHistory.slice(
    (historyPage - 1) * itemsPerPage,
    historyPage * itemsPerPage,
  );

  function showMessage(message, type = "success") {
    setSuccessMessage(type === "success" ? message : "");
    setErrorMessage(type === "error" ? message : "");
  }

  function closeModal() {
    if (processing) return;

    setModalType("");
    setSelectedRequest(null);
    setApprovedQuantity("");
    setApprovedPrice("");
    setRepaymentMonths("");
    setRepaymentAmount("");
    setRepaymentReference("");
  }

  function openApprovalModal(request) {
    setSelectedRequest(request);
    setApprovedQuantity(request.requested_quantity || "");
    setApprovedPrice(request.approved_unit_price || "");
    setRepaymentMonths(request.repayment_months || "");
    setModalType("approve");
  }

  function openRejectModal(request) {
    setSelectedRequest(request);
    setModalType("reject");
  }

  function openIssueModal(request) {
    setSelectedRequest(request);
    setModalType("issue");
  }

  function openRepaymentModal(request) {
    setSelectedRequest(request);
    setRepaymentAmount("");
    setRepaymentDate(new Date().toISOString().split("T")[0]);
    setRepaymentReference("");
    setModalType("repayment");
  }

  async function reviewRequest(decision) {
    if (!selectedRequest) return;

    if (decision === "approved") {
      const quantity = Number(approvedQuantity);
      const price = Number(approvedPrice);
      const months = Number(repaymentMonths);

      if (
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        quantity > Number(selectedRequest.requested_quantity)
      ) {
        showMessage(
          "Enter a valid approved quantity that does not exceed the requested quantity.",
          "error",
        );
        return;
      }

      if (!Number.isFinite(price) || price <= 0) {
        showMessage("Enter a valid unit price.", "error");
        return;
      }

      if (!Number.isInteger(months) || months <= 0) {
        showMessage("Enter a valid repayment period.", "error");
        return;
      }
    }

    setProcessing(true);
    showMessage("");

    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
      showMessage("Unable to verify the logged-in administrator.", "error");
      setProcessing(false);
      return;
    }

    const updates =
      decision === "approved"
        ? {
            status: "approved",
            approved_quantity: Number(approvedQuantity),
            approved_unit_price: Number(approvedPrice),
            total_cost: Number(approvedQuantity) * Number(approvedPrice),
            repayment_months: Number(repaymentMonths),
            approved_by: userData.user.id,
            approved_at: new Date().toISOString(),
          }
        : {
            status: "rejected",
            approved_by: userData.user.id,
            approved_at: new Date().toISOString(),
          };

    const { error } = await supabase
      .from("commodity_requests")
      .update(updates)
      .eq("id", selectedRequest.id)
      .eq("status", "pending");

    if (error) {
      showMessage(error.message, "error");
    } else {
      showMessage(
        decision === "approved"
          ? "Commodity request approved successfully."
          : "Commodity request rejected successfully.",
      );

      closeModal();
      await fetchCommodityData();
    }

    setProcessing(false);
  }

  async function issueCommodity() {
    if (!selectedRequest) return;

    setProcessing(true);
    showMessage("");

    const { error } = await supabase.rpc("issue_commodity_request", {
      p_request_id: selectedRequest.id,
    });

    if (error) {
      showMessage(error.message, "error");
    } else {
      showMessage("Commodity issued successfully.");
      closeModal();
      await fetchCommodityData();
    }

    setProcessing(false);
  }

  async function submitRepayment() {
    if (!selectedRequest) return;

    const amount = Number(repaymentAmount);
    const outstanding = getOutstanding(selectedRequest);

    if (!Number.isFinite(amount) || amount <= 0) {
      showMessage("Enter a valid repayment amount.", "error");
      return;
    }

    if (amount > outstanding) {
      showMessage("Repayment cannot exceed the outstanding balance.", "error");
      return;
    }

    if (!repaymentDate) {
      showMessage("Select a payment date.", "error");
      return;
    }

    setProcessing(true);
    showMessage("");

    const { error } = await supabase.rpc("record_direct_commodity_repayment", {
      p_commodity_request_id: selectedRequest.id,
      p_amount: amount,
      p_payment_date: repaymentDate,
      p_reference: repaymentReference.trim() || null,
    });

    if (error) {
      showMessage(error.message, "error");
    } else {
      showMessage("Commodity repayment recorded successfully.");
      closeModal();
      await fetchCommodityData();
    }

    setProcessing(false);
  }

  return (
    <div className="dashboard-page">
      <div className="page-header">
        <div>
          <h1>Commodity Management</h1>
          <p>
            Manage member commodity requests, approvals, issuance and
            repayments.
          </p>
        </div>
      </div>

      {successMessage && (
        <div className="success-message">{successMessage}</div>
      )}

      {errorMessage && <div className="error-message">{errorMessage}</div>}

      {/* SUMMARY CARDS */}
      <div className="stats-grid">
        <div className="stat-card">
          <h3>Total Requests</h3>
          <h2>{requests.length}</h2>
        </div>

        <div className="stat-card">
          <h3>Pending Requests</h3>
          <h2>{pendingRequests.length}</h2>
        </div>

        <div className="stat-card">
          <h3>Approved for Issuance</h3>
          <h2>{approvedRequests.length}</h2>
        </div>

        <div className="stat-card">
          <h3>Issued / Repaying</h3>
          <h2>{issuedRequests.length}</h2>
        </div>

        <div className="stat-card">
          <h3>Total Repaid</h3>
          <h2>{formatCurrency(totalRepaid)}</h2>
        </div>

        <div className="stat-card">
          <h3>Outstanding Balance</h3>
          <h2>{formatCurrency(totalOutstanding)}</h2>
        </div>
      </div>

      {/* COMMODITY REQUESTS */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Commodity Requests</h2>
            <p>Review member requests and manage approvals and issuance.</p>
          </div>
        </div>

        <div className="table-container">
          {loading ? (
            <p style={{ padding: "20px" }}>Loading commodity requests...</p>
          ) : (
            <table className="members-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Membership ID</th>
                  <th>IPPIS Number</th>
                  <th>Commodity</th>
                  <th>Requested Qty.</th>
                  <th>Approved Qty.</th>
                  <th>Total Cost</th>
                  <th>Repayment Period</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.length === 0 ? (
                  <tr>
                    <td colSpan="10" style={{ textAlign: "center" }}>
                      No commodity requests found.
                    </td>
                  </tr>
                ) : (
                  paginatedRequests.map((request) => {
                    const member = request.members || {};

                    return (
                      <tr key={request.id}>
                        <td>{member.full_name || "-"}</td>
                        <td>{member.membership_id || "-"}</td>
                        <td>{member.ippis_number || "-"}</td>
                        <td>{request.requested_commodity || "-"}</td>
                        <td>{request.requested_quantity}</td>
                        <td>{request.approved_quantity ?? "-"}</td>
                        <td>{formatCurrency(request.total_cost)}</td>
                        <td>
                          {request.repayment_months
                            ? `${request.repayment_months} months`
                            : "-"}
                        </td>
                        <td>{request.status}</td>
                        <td>
                          {request.status === "pending" && (
                            <>
                              <button
                                onClick={() => openApprovalModal(request)}
                              >
                                Review
                              </button>{" "}
                              <button onClick={() => openRejectModal(request)}>
                                Reject
                              </button>
                            </>
                          )}

                          {request.status === "approved" && (
                            <button onClick={() => openIssueModal(request)}>
                              Issue
                            </button>
                          )}

                          {["issued", "repaying"].includes(request.status) &&
                            getOutstanding(request) > 0 && (
                              <button
                                onClick={() => openRepaymentModal(request)}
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
          )}
        </div>

        {!loading && (
          <Pagination
            currentPage={requestPage}
            totalItems={filteredRequests.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setRequestPage}
          />
        )}
      </section>

      {/* COMMODITY RECORDS */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Commodity Records</h2>
            <p>View issued commodities, repayments and outstanding balances.</p>
          </div>

          <div className="section-actions commodity-history-controls">
            <input
              type="text"
              placeholder="Search member, IPPIS or commodity..."
              value={recordsSearch}
              onChange={(e) => {
                setRecordsSearch(e.target.value);
                setRecordsPage(1);
              }}
            />

            <button type="button" onClick={fetchCommodityData}>
              Refresh
            </button>
          </div>
        </div>

        <div className="table-container">
          <table className="members-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Membership ID</th>
                <th>IPPIS Number</th>
                <th>Commodity</th>
                <th>Requested Qty.</th>
                <th>Approved Qty.</th>
                <th>Total Cost</th>
                <th>Repaid</th>
                <th>Outstanding</th>
                <th>Repayment Period</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="12" style={{ textAlign: "center" }}>
                    Loading commodity records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="12" style={{ textAlign: "center" }}>
                    No commodity records found.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((request) => {
                  const member = request.members || {};

                  return (
                    <tr key={request.id}>
                      <td>{member.full_name || "-"}</td>
                      <td>{member.membership_id || "-"}</td>
                      <td>{member.ippis_number || "-"}</td>
                      <td>{request.requested_commodity || "-"}</td>
                      <td>{request.requested_quantity}</td>
                      <td>{request.approved_quantity ?? "-"}</td>
                      <td>{formatCurrency(request.total_cost)}</td>
                      <td>{formatCurrency(getTotalRepaid(request))}</td>
                      <td>{formatCurrency(getOutstanding(request))}</td>
                      <td>
                        {request.repayment_months
                          ? `${request.repayment_months} months`
                          : "-"}
                      </td>
                      <td>{request.status}</td>
                      <td>
                        {["issued", "repaying"].includes(request.status) &&
                          getOutstanding(request) > 0 && (
                            <button onClick={() => openRepaymentModal(request)}>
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

        {!loading && (
          <Pagination
            currentPage={recordsPage}
            totalItems={filteredRecords.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setRecordsPage}
          />
        )}
      </section>

      {/* REPAYMENT HISTORY */}
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Commodity Repayment History</h2>
            <p>View and search all recorded commodity repayments.</p>
          </div>

          <div className="section-actions commodity-history-controls">
            <input
              type="text"
              placeholder="Search member, Membership ID, IPPIS or commodity..."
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

        <div className="table-container">
          <table className="members-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>IPPIS Number</th>
                <th>Commodity</th>
                <th>Amount</th>
                <th>Payment Date</th>
                <th>Payroll Period</th>
                <th>Reference</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center" }}>
                    Loading repayment history...
                  </td>
                </tr>
              ) : filteredRepaymentHistory.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center" }}>
                    No commodity repayments recorded yet.
                  </td>
                </tr>
              ) : (
                paginatedRepaymentHistory.map((repayment) => (
                  <tr key={repayment.id}>
                    <td>{repayment.member?.full_name || "-"}</td>
                    <td>{repayment.member?.ippis_number || "-"}</td>
                    <td>{repayment.requested_commodity || "-"}</td>
                    <td>{formatCurrency(repayment.amount)}</td>
                    <td>{formatDate(repayment.payment_date)}</td>
                    <td>{repayment.payroll_period || "-"}</td>
                    <td>{repayment.reference || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {!loading && (
          <Pagination
            currentPage={historyPage}
            totalItems={filteredRepaymentHistory.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setHistoryPage}
          />
        )}
      </section>

      {/* APPROVAL MODAL */}
      <Modal
        isOpen={modalType === "approve"}
        onClose={closeModal}
        title="Approve Commodity Request"
      >
        {selectedRequest && (
          <div className="member-form">
            <p>
              <strong>Member:</strong> {selectedRequest.members?.full_name}
            </p>

            <p>
              <strong>Commodity:</strong> {selectedRequest.requested_commodity}
            </p>

            <p>
              <strong>Requested Quantity:</strong>{" "}
              {selectedRequest.requested_quantity}
            </p>

            <div style={{ marginTop: "20px" }}>
              <label>Approved Quantity</label>
              <input
                type="number"
                min="1"
                max={selectedRequest.requested_quantity}
                value={approvedQuantity}
                onChange={(e) => setApprovedQuantity(e.target.value)}
              />

              <label>Unit Price (₦)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={approvedPrice}
                onChange={(e) => setApprovedPrice(e.target.value)}
              />

              <label>Repayment Period (Months)</label>
              <input
                type="number"
                min="1"
                step="1"
                value={repaymentMonths}
                onChange={(e) => setRepaymentMonths(e.target.value)}
              />

              <p style={{ marginTop: "15px" }}>
                <strong>Total Cost:</strong>{" "}
                {formatCurrency(
                  Number(approvedQuantity || 0) * Number(approvedPrice || 0),
                )}
              </p>
            </div>

            <div className="form-actions">
              <button
                onClick={() => reviewRequest("approved")}
                disabled={processing}
              >
                {processing ? "Processing..." : "Approve Request"}
              </button>

              <button onClick={closeModal} disabled={processing}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* REJECTION MODAL */}
      <Modal
        isOpen={modalType === "reject"}
        onClose={closeModal}
        title="Reject Commodity Request"
      >
        {selectedRequest && (
          <div>
            <p>
              Are you sure you want to reject the commodity request from{" "}
              <strong>{selectedRequest.members?.full_name}</strong> for{" "}
              <strong>{selectedRequest.requested_commodity}</strong>?
            </p>

            <div className="form-actions" style={{ marginTop: "20px" }}>
              <button
                onClick={() => reviewRequest("rejected")}
                disabled={processing}
              >
                {processing ? "Processing..." : "Confirm Rejection"}
              </button>

              <button onClick={closeModal} disabled={processing}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ISSUANCE MODAL */}
      <Modal
        isOpen={modalType === "issue"}
        onClose={closeModal}
        title="Issue Commodity"
      >
        {selectedRequest && (
          <div>
            <p>
              Confirm that you have purchased and are ready to issue the
              approved commodity to{" "}
              <strong>{selectedRequest.members?.full_name}</strong>.
            </p>

            <p style={{ marginTop: "12px" }}>
              <strong>Commodity:</strong> {selectedRequest.requested_commodity}
            </p>

            <p>
              <strong>Approved Quantity:</strong>{" "}
              {selectedRequest.approved_quantity}
            </p>

            <p>
              <strong>Total Cost:</strong>{" "}
              {formatCurrency(selectedRequest.total_cost)}
            </p>

            <div className="form-actions" style={{ marginTop: "20px" }}>
              <button onClick={issueCommodity} disabled={processing}>
                {processing ? "Issuing..." : "Confirm Issuance"}
              </button>

              <button onClick={closeModal} disabled={processing}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* REPAYMENT MODAL */}
      <Modal
        isOpen={modalType === "repayment"}
        onClose={closeModal}
        title="Record Commodity Repayment"
      >
        {selectedRequest && (
          <div className="loan-approval-form">
            <div className="form-group">
              <label>Member</label>
              <p>{selectedRequest.members?.full_name}</p>
            </div>

            <div className="form-group">
              <label>Commodity</label>
              <p>{selectedRequest.requested_commodity}</p>
            </div>

            <div className="monthly-repayment-preview">
              <p>Total Cost: {formatCurrency(selectedRequest.total_cost)}</p>
              <p>
                Total Repaid: {formatCurrency(getTotalRepaid(selectedRequest))}
              </p>
              <p>
                Outstanding: {formatCurrency(getOutstanding(selectedRequest))}
              </p>
            </div>

            <div className="form-group">
              <label>Repayment Amount (₦)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={getOutstanding(selectedRequest)}
                value={repaymentAmount}
                onChange={(e) => setRepaymentAmount(e.target.value)}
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
              <label>Reference (Optional)</label>
              <input
                type="text"
                value={repaymentReference}
                onChange={(e) => setRepaymentReference(e.target.value)}
                placeholder="Enter payment reference"
              />
            </div>

            <div className="modal-actions">
              <button onClick={submitRepayment} disabled={processing}>
                {processing ? "Saving..." : "Record Repayment"}
              </button>

              <button onClick={closeModal} disabled={processing}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default Commodity;

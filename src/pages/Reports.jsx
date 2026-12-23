
import { useState, useEffect } from "react";
import { supabase } from "../../supabase";
import Pagination from "../components/Pagination.jsx";

function Reports() {
  const [transactions, setTransactions] = useState([]);
  const [members, setMembers] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loanRequests, setLoanRequests] = useState([]);
  const [loanRepayments, setLoanRepayments] = useState([]);
  const [commodityRequests, setCommodityRequests] = useState([]);
  const [commodityRepayments, setCommodityRepayments] = useState([]);
  const [payrollImports, setPayrollImports] = useState([]);
  const [payrollRecords, setPayrollRecords] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("savings");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [tablePages, setTablePages] = useState({});

  const itemsPerPage = 10;

  // PAGINATION
  const getPageDetails = (tableKey, rows) => {
    const totalPages = Math.max(1, Math.ceil(rows.length / itemsPerPage));
    const currentPage = Math.min(tablePages[tableKey] || 1, totalPages);
    const startIndex = (currentPage - 1) * itemsPerPage;

    return {
      currentPage,
      pageRows: rows.slice(startIndex, startIndex + itemsPerPage),
    };
  };

  const changeTablePage = (tableKey, page) => {
    setTablePages((previous) => ({
      ...previous,
      [tableKey]: page,
    }));
  };

  const renderPagination = (tableKey, rows) => {
    const { currentPage } = getPageDetails(tableKey, rows);

    return (
      <Pagination
        currentPage={currentPage}
        totalItems={rows.length}
        itemsPerPage={itemsPerPage}
        onPageChange={(page) => changeTablePage(tableKey, page)}
      />
    );
  };

  // CSV EXPORT
  const downloadCSV = (filename, headers, rows) => {
    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
  };

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 2,
    }).format(Number(amount || 0));

  const formatDate = (dateValue) =>
    dateValue
      ? new Date(dateValue).toLocaleDateString("en-NG")
      : "—";

  // FETCH REPORT DATA
  const fetchReports = async () => {
    setLoading(true);
    setError("");

    const results = await Promise.all([
      supabase
        .from("savings_transactions")
        .select(`
          id, member_id, transaction_type, amount,
          transaction_date, status, reference,
          members (full_name, membership_id, ippis_number)
        `)
        .order("transaction_date", { ascending: false }),

      supabase
        .from("members")
        .select("id, full_name, membership_id, ippis_number")
        .order("full_name", { ascending: true }),

      supabase
        .from("loans")
        .select(`
          id, member_id, requested_amount, approved_amount,
          repayment_months, reason, status, approved_at,
          disbursed_at, created_at,
          members (full_name, membership_id)
        `)
        .order("created_at", { ascending: false }),

      supabase
        .from("loan_requests")
        .select(`
          id, member_id, requested_amount, approved_amount,
          repayment_months, reason, status, created_at,
          members (full_name, membership_id)
        `)
        .order("created_at", { ascending: false }),

      supabase
        .from("loan_repayments")
        .select("id, loan_id, amount, payment_date, payroll_period, reference")
        .order("payment_date", { ascending: false }),

      supabase
        .from("commodity_requests")
        .select(`
          id, member_id, commodity_id, requested_commodity,
          requested_quantity, approved_quantity, approved_unit_price,
          total_cost, repayment_months, status, approved_at,
          issued_at, created_at,
          members (full_name, membership_id),
          commodities (name)
        `)
        .order("created_at", { ascending: false }),

      supabase
        .from("commodity_repayments")
        .select(`
          id, commodity_request_id, amount, payment_date,
          payroll_period, reference,
          commodity_requests (
            id, requested_commodity, total_cost,
            members (full_name, membership_id),
            commodities (name)
          )
        `)
        .order("payment_date", { ascending: false }),

      supabase
        .from("payroll_imports")
        .select(`
          id, import_type, payroll_period, file_name, status,
          total_rows, matched_rows, unmatched_rows, duplicate_rows,
          total_amount, uploaded_at, approved_at, notes
        `)
        .order("uploaded_at", { ascending: false }),

      supabase
        .from("payroll_import_records")
        .select(`
          id, import_id, ippis_number, full_name, file_number,
          department, amount, member_id, processing_status,
          issue_description, created_at, unallocated_amount
        `)
        .order("created_at", { ascending: false }),
    ]);

    const [
      transactionsResult,
      membersResult,
      loansResult,
      loanRequestsResult,
      loanRepaymentsResult,
      commodityRequestsResult,
      commodityRepaymentsResult,
      payrollImportsResult,
      payrollRecordsResult,
    ] = results;

    const errors = results
      .filter((result) => result.error)
      .map((result) => result.error.message);

    if (errors.length) {
      setError(errors.join(" | "));
    }

    setTransactions(transactionsResult.data || []);
    setMembers(membersResult.data || []);
    setLoans(loansResult.data || []);
    setLoanRequests(loanRequestsResult.data || []);
    setLoanRepayments(loanRepaymentsResult.data || []);
    setCommodityRequests(commodityRequestsResult.data || []);
    setCommodityRepayments(commodityRepaymentsResult.data || []);
    setPayrollImports(payrollImportsResult.data || []);
    setPayrollRecords(payrollRecordsResult.data || []);

    setLoading(false);
  };

  useEffect(() => {
    fetchReports();
  }, []);

  useEffect(() => {
    setTablePages({});
  }, [startDate, endDate, activeTab]);

  // DATE FILTER
  const isWithinDateRange = (dateValue) => {
    if (!dateValue) return false;

    const date = String(dateValue).slice(0, 10);

    return (
      (!startDate || date >= startDate) &&
      (!endDate || date <= endDate)
    );
  };

  const clearDates = () => {
    setStartDate("");
    setEndDate("");
  };

  // SAVINGS CALCULATIONS
  const filteredTransactions = transactions.filter((item) =>
    isWithinDateRange(item.transaction_date),
  );

  const totalContributions = filteredTransactions
    .filter(
      (item) =>
        item.transaction_type === "contribution" &&
        item.status === "completed",
    )
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totalWithdrawals = filteredTransactions
    .filter(
      (item) =>
        item.transaction_type === "withdrawal" &&
        item.status === "completed",
    )
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const outstandingWithdrawals = filteredTransactions
    .filter(
      (item) =>
        item.transaction_type === "withdrawal" &&
        item.status === "approved",
    )
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const totalSavingsBalance = totalContributions - totalWithdrawals;

  // Member balances are current balances, not date-filtered balances.
  const memberBalances = members.map((member) => {
    const memberTransactions = transactions.filter(
      (item) => item.member_id === member.id,
    );

    const contributions = memberTransactions
      .filter(
        (item) =>
          item.transaction_type === "contribution" &&
          item.status === "completed",
      )
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const withdrawals = memberTransactions
      .filter(
        (item) =>
          item.transaction_type === "withdrawal" &&
          item.status === "completed",
      )
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const pendingWithdrawals = memberTransactions
      .filter(
        (item) =>
          item.transaction_type === "withdrawal" &&
          item.status === "approved",
      )
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return {
      ...member,
      contributions,
      withdrawals,
      balance: contributions - withdrawals,
      availableBalance:
        contributions - withdrawals - pendingWithdrawals,
    };
  });

  // LOAN CALCULATIONS
  const disbursedLoans = loans.filter((item) => item.disbursed_at);

  const outstandingLoanDetails = disbursedLoans.map((loan) => {
    const totalRepaid = loanRepayments
      .filter((item) => item.loan_id === loan.id)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return {
      ...loan,
      totalRepaid,
      outstandingBalance: Math.max(
        0,
        Number(loan.approved_amount || 0) - totalRepaid,
      ),
    };
  });

  const filteredLoanRequests = loanRequests.filter((item) =>
    isWithinDateRange(item.created_at),
  );

  const filteredDisbursedLoans = disbursedLoans.filter((item) =>
    isWithinDateRange(item.disbursed_at),
  );

  const filteredLoanRepayments = loanRepayments.filter((item) =>
    isWithinDateRange(item.payment_date),
  );

  const totalDisbursed = filteredDisbursedLoans.reduce(
    (sum, item) => sum + Number(item.approved_amount || 0),
    0,
  );

  const totalLoanRepayments = filteredLoanRepayments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0,
  );

  // Current outstanding balance, independent of the date filter.
  const totalOutstandingLoans = outstandingLoanDetails.reduce(
    (sum, item) => sum + item.outstandingBalance,
    0,
  );

  const outstandingLoans = outstandingLoanDetails.filter(
    (item) => item.outstandingBalance > 0,
  );

  // COMMODITY CALCULATIONS
  const commodityRequestDetails = commodityRequests.map((request) => {
    const totalRepaid = commodityRepayments
      .filter((item) => item.commodity_request_id === request.id)
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return {
      ...request,
      totalRepaid,
      outstandingBalance: Math.max(
        0,
        Number(request.total_cost || 0) - totalRepaid,
      ),
    };
  });

  const filteredCommodityRequests = commodityRequests.filter((item) =>
    isWithinDateRange(item.created_at),
  );

  const filteredCommodityRepayments = commodityRepayments.filter((item) =>
    isWithinDateRange(item.payment_date),
  );

  const totalCommodityRepayments = filteredCommodityRepayments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0,
  );

  // Current outstanding commodity balances, independent of the date filter.
  const totalCommodityOutstanding = commodityRequestDetails
    .filter(
      (item) =>
        item.status === "issued" || item.status === "repaying",
    )
    .reduce((sum, item) => sum + item.outstandingBalance, 0);

  const outstandingCommodityBalances = commodityRequestDetails.filter(
    (item) =>
      (item.status === "issued" || item.status === "repaying") &&
      item.outstandingBalance > 0,
  );

  const totalCommodityOrderValue = filteredCommodityRequests.reduce(
    (sum, item) => sum + Number(item.total_cost || 0),
    0,
  );

  // PAYROLL CALCULATIONS
  const payrollImportsForSummary = payrollImports.filter((item) =>
    isWithinDateRange(item.uploaded_at),
  );

  const payrollRecordsForSummary = payrollRecords.filter((item) =>
    isWithinDateRange(item.created_at),
  );

  const approvedImportIds = new Set(
    payrollImportsForSummary
      .filter((item) => item.status === "approved")
      .map((item) => item.id),
  );

  const approvedPayrollRecords = payrollRecordsForSummary.filter(
    (item) => approvedImportIds.has(item.import_id),
  );

  const totalPayrollImports = payrollImportsForSummary.length;

  const totalPayrollRows = payrollImportsForSummary.reduce(
    (sum, item) => sum + Number(item.total_rows || 0),
    0,
  );

  const totalMatchedRows = payrollImportsForSummary.reduce(
    (sum, item) => sum + Number(item.matched_rows || 0),
    0,
  );

  const totalUnmatchedRows = payrollImportsForSummary.reduce(
    (sum, item) => sum + Number(item.unmatched_rows || 0),
    0,
  );

  const totalDuplicateRows = payrollImportsForSummary.reduce(
    (sum, item) => sum + Number(item.duplicate_rows || 0),
    0,
  );

  // Only processed/approved records count as processed deductions.
  const totalPayrollAmount = approvedPayrollRecords
    .filter((item) =>
      ["processed", "approved"].includes(item.processing_status),
    )
    .reduce(
      (sum, item) =>
        sum +
        Math.max(
          0,
          Number(item.amount || 0) -
            Number(item.unallocated_amount || 0),
        ),
      0,
    );

  // Include unmatched records as well as partially allocated records.
  const totalUnallocatedAmount = approvedPayrollRecords.reduce(
    (sum, item) =>
      sum + Math.max(0, Number(item.unallocated_amount || 0)),
    0,
  );

  const filteredPayrollImports = payrollImports.filter((item) =>
    isWithinDateRange(item.uploaded_at),
  );

  const filteredPayrollRecords = payrollRecords.filter((item) =>
    isWithinDateRange(item.created_at),
  );

  // SAVINGS EXPORTS
  const exportTransactions = () => {
    const headers = [
      "Member Name",
      "Transaction Type",
      "Date",
      "Amount",
      "Status",
      "Reference",
    ];

    const rows = filteredTransactions.map((item) => [
      item.members?.full_name || "Unknown Member",
      item.transaction_type,
      item.transaction_date,
      item.amount,
      item.status,
      item.reference || "",
    ]);

    downloadCSV("coopledger-savings-transactions.csv", headers, rows);
  };

  const exportMemberBalances = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "IPPIS Number",
      "Total Contributions",
      "Total Withdrawals",
      "Actual Balance",
      "Available Balance",
    ];

    const rows = memberBalances.map((member) => [
      member.full_name,
      member.membership_id || "",
      member.ippis_number || "",
      member.contributions,
      member.withdrawals,
      member.balance,
      member.availableBalance,
    ]);

    downloadCSV("coopledger-member-savings-balances.csv", headers, rows);
  };

  // LOAN EXPORTS
  const exportLoanApplications = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Requested Amount",
      "Approved Amount",
      "Repayment Months",
      "Application Date",
      "Status",
    ];

    const rows = filteredLoanRequests.map((item) => [
      item.members?.full_name || "Unknown Member",
      item.members?.membership_id || "",
      item.requested_amount,
      item.approved_amount || "",
      item.repayment_months || "",
      item.created_at,
      item.status,
    ]);

    downloadCSV("coopledger-loan-applications.csv", headers, rows);
  };

  const exportDisbursedLoans = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Approved Amount",
      "Repayment Months",
      "Disbursement Date",
      "Status",
    ];

    const rows = filteredDisbursedLoans.map((item) => [
      item.members?.full_name || "Unknown Member",
      item.members?.membership_id || "",
      item.approved_amount || "",
      item.repayment_months || "",
      item.disbursed_at || "",
      item.status,
    ]);

    downloadCSV("coopledger-disbursed-loans.csv", headers, rows);
  };

  const exportLoanRepayments = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Loan Amount",
      "Repayment Amount",
      "Payment Date",
      "Payroll Period",
      "Reference",
    ];

    const rows = filteredLoanRepayments.map((repayment) => {
      const loan = loans.find((item) => item.id === repayment.loan_id);

      return [
        loan?.members?.full_name || "Unknown Member",
        loan?.members?.membership_id || "",
        loan?.approved_amount || "",
        repayment.amount,
        repayment.payment_date,
        repayment.payroll_period || "",
        repayment.reference || "",
      ];
    });

    downloadCSV("coopledger-loan-repayments.csv", headers, rows);
  };

  const exportOutstandingLoanBalances = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Loan Amount",
      "Amount Repaid",
      "Outstanding Balance",
      "Status",
    ];

    const rows = outstandingLoans.map((loan) => [
      loan.members?.full_name || "Unknown Member",
      loan.members?.membership_id || "",
      loan.approved_amount || 0,
      loan.totalRepaid,
      loan.outstandingBalance,
      loan.status,
    ]);

    downloadCSV("coopledger-outstanding-loan-balances.csv", headers, rows);
  };

  // COMMODITY EXPORTS
  const exportCommodityRequests = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Commodity Requested",
      "Requested Quantity",
      "Approved Quantity",
      "Total Cost",
      "Repayment Months",
      "Request Date",
      "Status",
    ];

    const rows = filteredCommodityRequests.map((item) => [
      item.members?.full_name || "Unknown Member",
      item.members?.membership_id || "",
      item.requested_commodity || item.commodities?.name || "",
      item.requested_quantity,
      item.approved_quantity || "",
      item.total_cost || "",
      item.repayment_months || "",
      item.created_at,
      item.status,
    ]);

    downloadCSV("coopledger-commodity-requests.csv", headers, rows);
  };

  const exportCommodityRepayments = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Commodity Requested",
      "Total Cost",
      "Repayment Amount",
      "Payment Date",
      "Payroll Period",
      "Reference",
    ];

    const rows = filteredCommodityRepayments.map((repayment) => {
      const request = repayment.commodity_requests;

      return [
        request?.members?.full_name || "Unknown Member",
        request?.members?.membership_id || "",
        request?.requested_commodity || request?.commodities?.name || "",
        request?.total_cost || "",
        repayment.amount,
        repayment.payment_date,
        repayment.payroll_period || "",
        repayment.reference || "",
      ];
    });

    downloadCSV("coopledger-commodity-repayments.csv", headers, rows);
  };

  const exportOutstandingCommodityBalances = () => {
    const headers = [
      "Member Name",
      "Membership Number",
      "Commodity Requested",
      "Total Cost",
      "Amount Repaid",
      "Outstanding Balance",
      "Status",
    ];

    const rows = outstandingCommodityBalances.map((item) => [
      item.members?.full_name || "Unknown Member",
      item.members?.membership_id || "",
      item.requested_commodity || item.commodities?.name || "",
      item.total_cost || 0,
      item.totalRepaid,
      item.outstandingBalance,
      item.status,
    ]);

    downloadCSV("coopledger-outstanding-commodity-balances.csv", headers, rows);
  };

  // PAYROLL EXPORTS
  const exportPayrollImports = () => {
    const headers = [
      "Payroll Period",
      "File Name",
      "Import Type",
      "Status",
      "Total Rows",
      "Matched Rows",
      "Unmatched Rows",
      "Duplicate Rows",
      "Total Amount",
      "Upload Date",
    ];

    const rows = filteredPayrollImports.map((item) => [
      item.payroll_period,
      item.file_name,
      item.import_type,
      item.status,
      item.total_rows,
      item.matched_rows,
      item.unmatched_rows,
      item.duplicate_rows,
      item.total_amount,
      item.uploaded_at,
    ]);

    downloadCSV("payroll-imports-report.csv", headers, rows);
  };

  const exportPayrollRecords = () => {
    const headers = [
      "Full Name",
      "IPPIS Number",
      "File Number",
      "Department",
      "Amount",
      "Unallocated Amount",
      "Processing Status",
      "Issue Description",
    ];

    const rows = filteredPayrollRecords.map((item) => [
      item.full_name,
      item.ippis_number,
      item.file_number,
      item.department,
      item.amount,
      item.unallocated_amount,
      item.processing_status,
      item.issue_description,
    ]);

    downloadCSV("payroll-records-report.csv", headers, rows);
  };

  // SHARED DATE FILTERS
  const DateFilters = () => (
    <div className="report-filters">
      <div>
        <label>Start Date</label>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
      </div>

      <div>
        <label>End Date</label>
        <input
          type="date"
          value={endDate}
          min={startDate || undefined}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </div>

      <button
        type="button"
        className="btn-secondary"
        onClick={clearDates}
      >
        Clear Dates
      </button>
    </div>
  );

  const StatCard = ({ title, value }) => (
    <div className="stat-card">
      <h3>{title}</h3>
      <h2>{value}</h2>
    </div>
  );

  const Status = ({ value }) => (
    <span className={`status-badge ${value}`}>
      {value}
    </span>
  );

  return (
    <div className="dashboard-page reports-page">
      <div className="page-header">
        <div>
          <h1>Cooperative Reports</h1>
          <p>View and analyse reports across CoopLedger Cooperative.</p>
        </div>
      </div>

      <div className="dashboard-section">
        <div className="report-tabs">
          {["savings", "loans", "commodity", "payroll"].map((tab) => (
            <button
              key={tab}
              type="button"
              className={activeTab === tab ? "active" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading && <p>Loading reports...</p>}
      {error && <p className="error-message">{error}</p>}

      {/* SAVINGS REPORTS */}
      {!loading && !error && activeTab === "savings" && (
        <>
          <DateFilters />

          <div className="stats-grid">
            <StatCard
              title="Total Contributions"
              value={formatCurrency(totalContributions)}
            />
            <StatCard
              title="Total Withdrawals"
              value={formatCurrency(totalWithdrawals)}
            />
            <StatCard
              title="Outstanding Withdrawals"
              value={formatCurrency(outstandingWithdrawals)}
            />
            <StatCard
              title="Net Savings Activity"
              value={formatCurrency(totalSavingsBalance)}
            />
          </div>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Members' Savings Balances</h2>
                <p>Current contributions and available balances.</p>
              </div>
              <div className="section-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={exportMemberBalances}
                >
                  Export Member Balances to CSV
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Total Contributions</th>
                    <th>Total Withdrawals</th>
                    <th>Actual Balance</th>
                    <th>Available Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {memberBalances.length === 0 ? (
                    <tr><td colSpan="6">No registered members found.</td></tr>
                  ) : (
                    getPageDetails("savings-balances", memberBalances)
                      .pageRows.map((member) => (
                        <tr key={member.id}>
                          <td>{member.full_name}</td>
                          <td>{member.membership_id || "—"}</td>
                          <td>{formatCurrency(member.contributions)}</td>
                          <td>{formatCurrency(member.withdrawals)}</td>
                          <td>{formatCurrency(member.balance)}</td>
                          <td>{formatCurrency(member.availableBalance)}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("savings-balances", memberBalances)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Savings Transaction History</h2>
                <p>Transactions within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button
                  type="button"
                  className="btn-primary"
                  onClick={exportTransactions}
                >
                  Export Transactions to CSV
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Transaction Type</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.length === 0 ? (
                    <tr><td colSpan="6">No savings transactions found.</td></tr>
                  ) : (
                    getPageDetails("savings-transactions", filteredTransactions)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.members?.full_name || "Unknown Member"}</td>
                          <td>{item.transaction_type}</td>
                          <td>{formatDate(item.transaction_date)}</td>
                          <td>{formatCurrency(item.amount)}</td>
                          <td><Status value={item.status} /></td>
                          <td>{item.reference || "—"}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("savings-transactions", filteredTransactions)}
          </section>
        </>
      )}

      {/* LOAN REPORTS */}
      {!loading && !error && activeTab === "loans" && (
        <>
          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Loans Reports</h2>
                <p>Loan applications, approvals, disbursements and repayments.</p>
              </div>
            </div>
            <DateFilters />
          </section>

          <div className="stats-grid">
            <StatCard title="Total Loan Requests" value={filteredLoanRequests.length} />
            <StatCard
              title="Pending Requests"
              value={filteredLoanRequests.filter((item) => item.status === "pending").length}
            />
            <StatCard
              title="Approved Requests"
              value={filteredLoanRequests.filter((item) => item.status === "approved").length}
            />
            <StatCard
              title="Rejected Requests"
              value={filteredLoanRequests.filter((item) => item.status === "rejected").length}
            />
            <StatCard title="Total Disbursed" value={formatCurrency(totalDisbursed)} />
            <StatCard title="Total Repayments" value={formatCurrency(totalLoanRepayments)} />
            <StatCard title="Current Outstanding Loans" value={formatCurrency(totalOutstandingLoans)} />
          </div>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Loan Applications</h2>
                <p>Applications submitted within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportLoanApplications}>
                  Export Loan Applications
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Requested Amount</th>
                    <th>Approved Amount</th>
                    <th>Repayment Months</th>
                    <th>Application Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLoanRequests.length === 0 ? (
                    <tr><td colSpan="7">No loan applications found.</td></tr>
                  ) : (
                    getPageDetails("loan-applications", filteredLoanRequests)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.members?.full_name || "Unknown Member"}</td>
                          <td>{item.members?.membership_id || "—"}</td>
                          <td>{formatCurrency(item.requested_amount)}</td>
                          <td>{item.approved_amount ? formatCurrency(item.approved_amount) : "—"}</td>
                          <td>{item.repayment_months || "—"}</td>
                          <td>{formatDate(item.created_at)}</td>
                          <td><Status value={item.status} /></td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("loan-applications", filteredLoanRequests)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Disbursed Loans</h2>
                <p>Loans disbursed within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportDisbursedLoans}>
                  Export Disbursed Loans
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Approved Amount</th>
                    <th>Repayment Months</th>
                    <th>Disbursement Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDisbursedLoans.length === 0 ? (
                    <tr><td colSpan="6">No disbursed loans found.</td></tr>
                  ) : (
                    getPageDetails("disbursed-loans", filteredDisbursedLoans)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.members?.full_name || "Unknown Member"}</td>
                          <td>{item.members?.membership_id || "—"}</td>
                          <td>{formatCurrency(item.approved_amount)}</td>
                          <td>{item.repayment_months || "—"}</td>
                          <td>{formatDate(item.disbursed_at)}</td>
                          <td><Status value={item.status} /></td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("disbursed-loans", filteredDisbursedLoans)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Loan Repayment History</h2>
                <p>Repayments recorded within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportLoanRepayments}>
                  Export Loan Repayments
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Loan Amount</th>
                    <th>Repayment Amount</th>
                    <th>Payment Date</th>
                    <th>Payroll Period</th>
                    <th>Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLoanRepayments.length === 0 ? (
                    <tr><td colSpan="7">No loan repayments found.</td></tr>
                  ) : (
                    getPageDetails("loan-repayments", filteredLoanRepayments)
                      .pageRows.map((repayment) => {
                        const loan = loans.find((item) => item.id === repayment.loan_id);
                        return (
                          <tr key={repayment.id}>
                            <td>{loan?.members?.full_name || "Unknown Member"}</td>
                            <td>{loan?.members?.membership_id || "—"}</td>
                            <td>{loan ? formatCurrency(loan.approved_amount) : "—"}</td>
                            <td>{formatCurrency(repayment.amount)}</td>
                            <td>{formatDate(repayment.payment_date)}</td>
                            <td>{repayment.payroll_period || "—"}</td>
                            <td>{repayment.reference || "—"}</td>
                          </tr>
                        );
                      })
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("loan-repayments", filteredLoanRepayments)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Outstanding Loan Balances</h2>
                <p>Current loans with balances still remaining to be repaid.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportOutstandingLoanBalances}>
                  Export Outstanding Loan Balances
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Approved Loan</th>
                    <th>Total Repaid</th>
                    <th>Outstanding Balance</th>
                    <th>Loan Status</th>
                  </tr>
                </thead>
                <tbody>
                  {outstandingLoans.length === 0 ? (
                    <tr><td colSpan="6">No outstanding loans found.</td></tr>
                  ) : (
                    getPageDetails("outstanding-loans", outstandingLoans)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.members?.full_name || "Unknown Member"}</td>
                          <td>{item.members?.membership_id || "—"}</td>
                          <td>{formatCurrency(item.approved_amount)}</td>
                          <td>{formatCurrency(item.totalRepaid)}</td>
                          <td>{formatCurrency(item.outstandingBalance)}</td>
                          <td><Status value={item.status} /></td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("outstanding-loans", outstandingLoans)}
          </section>
        </>
      )}

      {/* COMMODITY REPORTS */}
      {!loading && !error && activeTab === "commodity" && (
        <>
          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Commodity Reports</h2>
                <p>Member commodity requests, approvals, issued orders and repayments.</p>
              </div>
            </div>
            <DateFilters />
          </section>

          <div className="stats-grid">
            <StatCard title="Total Commodity Requests" value={filteredCommodityRequests.length} />
            <StatCard
              title="Pending Requests"
              value={filteredCommodityRequests.filter((item) => item.status === "pending").length}
            />
            <StatCard
              title="Approved Requests"
              value={filteredCommodityRequests.filter((item) => item.status === "approved").length}
            />
            <StatCard
              title="Rejected Requests"
              value={filteredCommodityRequests.filter((item) => item.status === "rejected").length}
            />
            <StatCard
              title="Issued / Repaying"
              value={filteredCommodityRequests.filter(
                (item) => item.status === "issued" || item.status === "repaying",
              ).length}
            />
            <StatCard title="Total Order Value" value={formatCurrency(totalCommodityOrderValue)} />
            <StatCard title="Total Repayments" value={formatCurrency(totalCommodityRepayments)} />
            <StatCard title="Current Outstanding Balances" value={formatCurrency(totalCommodityOutstanding)} />
          </div>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Member Commodity Requests</h2>
                <p>Requests submitted within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportCommodityRequests}>
                  Export Commodity Requests
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Commodity Requested</th>
                    <th>Requested Quantity</th>
                    <th>Approved Quantity</th>
                    <th>Total Cost</th>
                    <th>Repayment Months</th>
                    <th>Request Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCommodityRequests.length === 0 ? (
                    <tr><td colSpan="9">No commodity requests found.</td></tr>
                  ) : (
                    getPageDetails("commodity-requests", filteredCommodityRequests)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.members?.full_name || "Unknown Member"}</td>
                          <td>{item.members?.membership_id || "—"}</td>
                          <td>{item.requested_commodity || item.commodities?.name || "—"}</td>
                          <td>{item.requested_quantity}</td>
                          <td>{item.approved_quantity || "—"}</td>
                          <td>{item.total_cost ? formatCurrency(item.total_cost) : "—"}</td>
                          <td>{item.repayment_months || "—"}</td>
                          <td>{formatDate(item.created_at)}</td>
                          <td><Status value={item.status} /></td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("commodity-requests", filteredCommodityRequests)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Commodity Repayment History</h2>
                <p>Repayments recorded within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportCommodityRepayments}>
                  Export Commodity Repayments
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Commodity</th>
                    <th>Amount Paid</th>
                    <th>Payment Date</th>
                    <th>Payroll Period</th>
                    <th>Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCommodityRepayments.length === 0 ? (
                    <tr><td colSpan="7">No commodity repayments found.</td></tr>
                  ) : (
                    getPageDetails("commodity-repayments", filteredCommodityRepayments)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.commodity_requests?.members?.full_name || "Unknown Member"}</td>
                          <td>{item.commodity_requests?.members?.membership_id || "—"}</td>
                          <td>
                            {item.commodity_requests?.requested_commodity ||
                              item.commodity_requests?.commodities?.name ||
                              "—"}
                          </td>
                          <td>{formatCurrency(item.amount)}</td>
                          <td>{formatDate(item.payment_date)}</td>
                          <td>{item.payroll_period || "—"}</td>
                          <td>{item.reference || "—"}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("commodity-repayments", filteredCommodityRepayments)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Outstanding Commodity Balances</h2>
                <p>Current commodity requests that still have unpaid balances.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportOutstandingCommodityBalances}>
                  Export Outstanding Balances
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Member Name</th>
                    <th>Membership Number</th>
                    <th>Commodity</th>
                    <th>Total Cost</th>
                    <th>Total Repaid</th>
                    <th>Outstanding Balance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {outstandingCommodityBalances.length === 0 ? (
                    <tr><td colSpan="7">No outstanding commodity balances found.</td></tr>
                  ) : (
                    getPageDetails("outstanding-commodity", outstandingCommodityBalances)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.members?.full_name || "Unknown Member"}</td>
                          <td>{item.members?.membership_id || "—"}</td>
                          <td>{item.requested_commodity || item.commodities?.name || "—"}</td>
                          <td>{formatCurrency(item.total_cost)}</td>
                          <td>{formatCurrency(item.totalRepaid)}</td>
                          <td>{formatCurrency(item.outstandingBalance)}</td>
                          <td><Status value={item.status} /></td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("outstanding-commodity", outstandingCommodityBalances)}
          </section>
        </>
      )}

      {/* PAYROLL REPORTS */}
      {!loading && !error && activeTab === "payroll" && (
        <>
          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Payroll Reports</h2>
                <p>Overview of uploaded payroll records and processing results.</p>
              </div>
            </div>
            <DateFilters />
          </section>

          <div className="stats-grid">
            <StatCard title="Total Imports" value={totalPayrollImports} />
            <StatCard title="Total Records" value={totalPayrollRows} />
            <StatCard title="Matched Records" value={totalMatchedRows} />
            <StatCard title="Unmatched Records" value={totalUnmatchedRows} />
            <StatCard title="Duplicate Records" value={totalDuplicateRows} />
            <StatCard title="Total Processed Deductions" value={formatCurrency(totalPayrollAmount)} />
            <StatCard title="Unallocated Amount" value={formatCurrency(totalUnallocatedAmount)} />
          </div>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Payroll Imports</h2>
                <p>Uploaded payroll files within the selected date range.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportPayrollImports}>
                  Export Payroll Imports
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Payroll Period</th>
                    <th>File Name</th>
                    <th>Import Type</th>
                    <th>Status</th>
                    <th>Total Rows</th>
                    <th>Matched</th>
                    <th>Unmatched</th>
                    <th>Duplicates</th>
                    <th>Total Amount</th>
                    <th>Upload Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayrollImports.length === 0 ? (
                    <tr><td colSpan="10">No payroll imports found.</td></tr>
                  ) : (
                    getPageDetails("payroll-imports", filteredPayrollImports)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.payroll_period}</td>
                          <td>{item.file_name || "—"}</td>
                          <td>{item.import_type}</td>
                          <td><Status value={item.status} /></td>
                          <td>{item.total_rows}</td>
                          <td>{item.matched_rows}</td>
                          <td>{item.unmatched_rows}</td>
                          <td>{item.duplicate_rows}</td>
                          <td>{formatCurrency(item.total_amount)}</td>
                          <td>{formatDate(item.uploaded_at)}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("payroll-imports", filteredPayrollImports)}
          </section>

          <section className="dashboard-section">
            <div className="section-header">
              <div>
                <h2>Payroll Import Records</h2>
                <p>Individual employee deductions and processing results.</p>
              </div>
              <div className="section-actions">
                <button className="btn-primary" type="button" onClick={exportPayrollRecords}>
                  Export Payroll Records
                </button>
              </div>
            </div>

            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Full Name</th>
                    <th>IPPIS Number</th>
                    <th>File Number</th>
                    <th>Department</th>
                    <th>Amount</th>
                    <th>Unallocated Amount</th>
                    <th>Processing Status</th>
                    <th>Issue Description</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPayrollRecords.length === 0 ? (
                    <tr><td colSpan="8">No payroll records found.</td></tr>
                  ) : (
                    getPageDetails("payroll-records", filteredPayrollRecords)
                      .pageRows.map((item) => (
                        <tr key={item.id}>
                          <td>{item.full_name || "—"}</td>
                          <td>{item.ippis_number || "—"}</td>
                          <td>{item.file_number || "—"}</td>
                          <td>{item.department || "—"}</td>
                          <td>{formatCurrency(item.amount)}</td>
                          <td>{formatCurrency(item.unallocated_amount)}</td>
                          <td><Status value={item.processing_status} /></td>
                          <td>{item.issue_description || "—"}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
            {renderPagination("payroll-records", filteredPayrollRecords)}
          </section>
        </>
      )}
    </div>
  );
}

export default Reports;

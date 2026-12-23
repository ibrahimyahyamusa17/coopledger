import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Wallet,
  HandCoins,
  ShoppingBag,
  ClipboardList,
  ArrowLeft,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { supabase } from "../../supabase";

function MemberDashboard() {
  const navigate = useNavigate();

  const [member, setMember] = useState(null);
  const [memberId, setMemberId] = useState(null);
  const [loading, setLoading] = useState(true);
  // Dashboard summary states
  const [dashboardSummary, setDashboardSummary] = useState({
    savingsBalance: 0,
    loanOutstanding: 0,
    commodityOutstanding: 0,
    pendingRequests: 0,
  });
  const [dashboardSummaryLoading, setDashboardSummaryLoading] = useState(true);
  const [dashboardSummaryError, setDashboardSummaryError] = useState("");
  const [summaryRefresh, setSummaryRefresh] = useState(0);
  const [activePage, setActivePage] = useState("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Request form states
  const [activeRequestType, setActiveRequestType] = useState("");
  const [withdrawalRequestAmount, setWithdrawalRequestAmount] = useState("");
  const [withdrawalRequestReason, setWithdrawalRequestReason] = useState("");
  const [loanRequestAmount, setLoanRequestAmount] = useState("");
  const [loanRequestReason, setLoanRequestReason] = useState("");
  const [commodityRequestName, setCommodityRequestName] = useState("");
  const [commodityRequestQuantity, setCommodityRequestQuantity] = useState("1");
  const [requestFormMessage, setRequestFormMessage] = useState("");
  const [requestSubmitting, setRequestSubmitting] = useState(false);

  // Savings states
  const [savingsBalance, setSavingsBalance] = useState(0);
  const [savingsTransactions, setSavingsTransactions] = useState([]);
  const [savingsLoading, setSavingsLoading] = useState(false);
  const [savingsError, setSavingsError] = useState("");
  const [savingsPage, setSavingsPage] = useState(1);

  // Loan states
  const [loanRequests, setLoanRequests] = useState([]);
  const [loans, setLoans] = useState([]);
  const [loanRepayments, setLoanRepayments] = useState([]);
  const [loansLoading, setLoansLoading] = useState(false);
  const [loansError, setLoansError] = useState("");
  const [loanRequestPage, setLoanRequestPage] = useState(1);
  const [loanRecordPage, setLoanRecordPage] = useState(1);
  const [loanRepaymentPage, setLoanRepaymentPage] = useState(1);

  // Commodity states
  const [commodityRequests, setCommodityRequests] = useState([]);
  const [commodityRepayments, setCommodityRepayments] = useState([]);
  const [commoditiesLoading, setCommoditiesLoading] = useState(false);
  const [commoditiesError, setCommoditiesError] = useState("");
  const [commodityRequestPage, setCommodityRequestPage] = useState(1);
  const [commodityRepaymentPage, setCommodityRepaymentPage] = useState(1);

  const rowsPerPage = 10;

  // Load logged-in member profile
  useEffect(() => {
    const loadMember = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;

      if (!user) {
        navigate("/login", { replace: true });
        return;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select(
          `
          member_id,
          members (
            full_name,
            membership_id,
            department
          )
        `,
        )
        .eq("id", user.id)
        .single();

      if (error || !data) {
        console.error("Member profile error:", error);
        setLoading(false);
        return;
      }

      setMemberId(data.member_id);
      setMember(data.members);
      setLoading(false);
    };

    loadMember();
  }, [navigate]);

  // Load dashboard summaries
  useEffect(() => {
    if (!memberId) return;

    let cancelled = false;

    const loadDashboardSummary = async () => {
      setDashboardSummaryLoading(true);
      setDashboardSummaryError("");

      // Load balances, loan records, commodity records and pending requests
      const [
        { data: savingsData, error: savingsError },
        { data: loanData, error: loanError },
        { data: commodityData, error: commodityError },
        { data: pendingSavings, error: pendingSavingsError },
        { data: pendingLoans, error: pendingLoansError },
        { data: pendingCommodities, error: pendingCommoditiesError },
      ] = await Promise.all([
        supabase
          .from("member_savings_balances")
          .select("savings_balance")
          .eq("member_id", memberId)
          .maybeSingle(),

        supabase
          .from("loans")
          .select("id, approved_amount")
          .eq("member_id", memberId),

        supabase
          .from("commodity_requests")
          .select("id, total_cost, status")
          .eq("member_id", memberId),

        supabase
          .from("savings_transactions")
          .select("id")
          .eq("member_id", memberId)
          .eq("status", "pending"),

        supabase
          .from("loan_requests")
          .select("id")
          .eq("member_id", memberId)
          .eq("status", "pending"),

        supabase
          .from("commodity_requests")
          .select("id")
          .eq("member_id", memberId)
          .eq("status", "pending"),
      ]);

      const errors = [
        savingsError,
        loanError,
        commodityError,
        pendingSavingsError,
        pendingLoansError,
        pendingCommoditiesError,
      ];

      if (errors.some(Boolean)) {
        console.error("Dashboard summary error:", errors);
        if (!cancelled) {
          setDashboardSummaryError(
            "Unable to load your dashboard summary. Please try again.",
          );
          setDashboardSummaryLoading(false);
        }
        return;
      }

      const loanRecords = loanData || [];
      const commodityRecords = commodityData || [];

      const loanIds = loanRecords.map((loan) => loan.id);
      const commodityIds = commodityRecords.map((request) => request.id);

      // Load loan and commodity repayments
      const [
        { data: loanRepaymentData, error: loanRepaymentError },
        { data: commodityRepaymentData, error: commodityRepaymentError },
      ] = await Promise.all([
        loanIds.length
          ? supabase
              .from("loan_repayments")
              .select("loan_id, amount")
              .in("loan_id", loanIds)
          : Promise.resolve({ data: [], error: null }),

        commodityIds.length
          ? supabase
              .from("commodity_repayments")
              .select("commodity_request_id, amount")
              .in("commodity_request_id", commodityIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (loanRepaymentError || commodityRepaymentError) {
        console.error("Dashboard repayment summary error:", {
          loanRepaymentError,
          commodityRepaymentError,
        });

        if (!cancelled) {
          setDashboardSummaryError(
            "Unable to load your outstanding balances. Please try again.",
          );
          setDashboardSummaryLoading(false);
        }
        return;
      }

      const loanRepaidById = (loanRepaymentData || []).reduce(
        (totals, repayment) => {
          totals[repayment.loan_id] =
            (totals[repayment.loan_id] || 0) + Number(repayment.amount || 0);
          return totals;
        },
        {},
      );

      const commodityRepaidById = (commodityRepaymentData || []).reduce(
        (totals, repayment) => {
          totals[repayment.commodity_request_id] =
            (totals[repayment.commodity_request_id] || 0) +
            Number(repayment.amount || 0);
          return totals;
        },
        {},
      );

      const loanOutstanding = loanRecords.reduce((total, loan) => {
        const repaid = loanRepaidById[loan.id] || 0;
        const outstanding = Math.max(
          0,
          Number(loan.approved_amount || 0) - repaid,
        );

        return total + outstanding;
      }, 0);

      const commodityOutstanding = commodityRecords.reduce((total, request) => {
        if (!["issued", "repaying"].includes(request.status)) return total;

        const repaid = commodityRepaidById[request.id] || 0;
        const outstanding = Math.max(
          0,
          Number(request.total_cost || 0) - repaid,
        );

        return total + outstanding;
      }, 0);

      if (!cancelled) {
        setDashboardSummary({
          savingsBalance: Number(savingsData?.savings_balance || 0),
          loanOutstanding,
          commodityOutstanding,
          pendingRequests:
            (pendingSavings || []).length +
            (pendingLoans || []).length +
            (pendingCommodities || []).length,
        });

        setDashboardSummaryLoading(false);
      }
    };

    loadDashboardSummary();

    return () => {
      cancelled = true;
    };
  }, [memberId, summaryRefresh]);

  // Load savings information
  useEffect(() => {
    if (activePage !== "savings" || !memberId) return;

    const loadSavings = async () => {
      setSavingsLoading(true);
      setSavingsError("");

      const { data: balanceData, error: balanceError } = await supabase
        .from("member_savings_balances")
        .select("savings_balance")
        .eq("member_id", memberId)
        .maybeSingle();

      if (balanceError) {
        console.error("Savings balance error:", balanceError);
        setSavingsError("Unable to load your savings balance.");
        setSavingsLoading(false);
        return;
      }

      const { data: transactionData, error: transactionError } = await supabase
        .from("savings_transactions")
        .select(
          `
            id,
            transaction_type,
            amount,
            transaction_date,
            created_at,
            reference,
            status,
            description
          `,
        )
        .eq("member_id", memberId)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false });

      if (transactionError) {
        console.error("Savings transactions error:", transactionError);
        setSavingsError("Unable to load your savings transactions.");
        setSavingsLoading(false);
        return;
      }

      setSavingsBalance(Number(balanceData?.savings_balance || 0));
      setSavingsTransactions(transactionData || []);
      setSavingsPage(1);
      setSavingsLoading(false);
    };

    loadSavings();
  }, [activePage, memberId]);

  // Load loan information
  useEffect(() => {
    if (activePage !== "loans" || !memberId) return;

    const loadLoans = async () => {
      setLoansLoading(true);
      setLoansError("");

      const { data: requestData, error: requestError } = await supabase
        .from("loan_requests")
        .select(
          `
          id,
          requested_amount,
          reason,
          approved_amount,
          repayment_months,
          status,
          created_at
        `,
        )
        .eq("member_id", memberId)
        .order("created_at", { ascending: false });

      if (requestError) {
        console.error("Loan requests error:", requestError);
        setLoansError("Unable to load your loan requests.");
        setLoansLoading(false);
        return;
      }

      const { data: loanData, error: loanError } = await supabase
        .from("loans")
        .select(
          `
          id,
          requested_amount,
          approved_amount,
          repayment_months,
          reason,
          status,
          disbursed_at,
          created_at
        `,
        )
        .eq("member_id", memberId)
        .order("created_at", { ascending: false });

      if (loanError) {
        console.error("Loans error:", loanError);
        setLoansError("Unable to load your loan records.");
        setLoansLoading(false);
        return;
      }

      const loanRecords = loanData || [];
      const loanIds = loanRecords.map((loan) => loan.id);

      let repaymentData = [];

      if (loanIds.length > 0) {
        const { data, error: repaymentError } = await supabase
          .from("loan_repayments")
          .select(
            `
            id,
            loan_id,
            amount,
            payment_date,
            created_at,
            payroll_period,
            reference
          `,
          )
          .in("loan_id", loanIds)
          .order("payment_date", { ascending: false })
          .order("created_at", { ascending: false });

        if (repaymentError) {
          console.error("Loan repayments error:", repaymentError);
          setLoansError("Unable to load your loan repayment history.");
          setLoansLoading(false);
          return;
        }

        repaymentData = data || [];
      }

      setLoanRequests(requestData || []);
      setLoans(loanRecords);
      setLoanRepayments(repaymentData);

      setLoanRequestPage(1);
      setLoanRecordPage(1);
      setLoanRepaymentPage(1);

      setLoansLoading(false);
    };

    loadLoans();
  }, [activePage, memberId]);

  // Load commodity information
  useEffect(() => {
    if (activePage !== "commodities" || !memberId) return;

    const loadCommodities = async () => {
      setCommoditiesLoading(true);
      setCommoditiesError("");

      // Load member commodity requests
      const { data: requestData, error: requestError } = await supabase
        .from("commodity_requests")
        .select(
          `
          id,
          requested_commodity,
          requested_quantity,
          approved_quantity,
          approved_unit_price,
          total_cost,
          repayment_months,
          status,
          created_at,
          issued_at
        `,
        )
        .eq("member_id", memberId)
        .order("created_at", { ascending: false });

      if (requestError) {
        console.error("Commodity requests error:", requestError);
        setCommoditiesError("Unable to load your commodity requests.");
        setCommoditiesLoading(false);
        return;
      }

      const requests = requestData || [];
      const requestIds = requests.map((request) => request.id);

      let repaymentData = [];

      // Load repayments for these requests
      if (requestIds.length > 0) {
        const { data, error: repaymentError } = await supabase
          .from("commodity_repayments")
          .select(
            `
            id,
            commodity_request_id,
            amount,
            payment_date,
            created_at,
            payroll_period,
            reference
          `,
          )
          .in("commodity_request_id", requestIds)
          .order("payment_date", { ascending: false })
          .order("created_at", { ascending: false });

        if (repaymentError) {
          console.error("Commodity repayments error:", repaymentError);
          setCommoditiesError(
            "Unable to load your commodity repayment history.",
          );
          setCommoditiesLoading(false);
          return;
        }

        repaymentData = data || [];
      }

      setCommodityRequests(requests);
      setCommodityRepayments(repaymentData);

      setCommodityRequestPage(1);
      setCommodityRepaymentPage(1);

      setCommoditiesLoading(false);
    };

    loadCommodities();
  }, [activePage, memberId]);

  // Submit a savings withdrawal request for the logged-in member
  const handleWithdrawalRequestSubmit = async (event) => {
    event.preventDefault();

    const amount = Number(withdrawalRequestAmount);
    const description = withdrawalRequestReason.trim();

    if (!memberId) {
      setRequestFormMessage(
        "Your member profile could not be identified. Please sign in again.",
      );
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setRequestFormMessage("Enter a valid withdrawal amount.");
      return;
    }

    setRequestSubmitting(true);
    setRequestFormMessage("");

    const { error } = await supabase.rpc("submit_savings_request", {
      p_transaction_type: "withdrawal",
      p_amount: amount,
      p_description: description || null,
      p_reference: null,
    });

    if (error) {
      console.error("Savings withdrawal request submission error:", error);
      setRequestFormMessage(
        error.message ||
          "Your savings withdrawal request could not be submitted. Please try again.",
      );
      setRequestSubmitting(false);
      return;
    }

    setWithdrawalRequestAmount("");
    setWithdrawalRequestReason("");
    setRequestFormMessage(
      "Your savings withdrawal request has been submitted successfully and is awaiting administrator review.",
    );
    setRequestSubmitting(false);
    setSummaryRefresh((current) => current + 1);
  };

  // Submit a loan request for the logged-in member
  const handleLoanRequestSubmit = async (event) => {
    event.preventDefault();

    const amount = Number(loanRequestAmount);
    const reason = loanRequestReason.trim();

    if (!memberId) {
      setRequestFormMessage(
        "Your member profile could not be identified. Please sign in again.",
      );
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0 || !reason) {
      setRequestFormMessage(
        "Enter a valid amount and reason for the loan request.",
      );
      return;
    }

    setRequestSubmitting(true);
    setRequestFormMessage("");

    const { error } = await supabase.from("loan_requests").insert({
      member_id: memberId,
      requested_amount: amount,
      reason,
      status: "pending",
    });

    if (error) {
      console.error("Loan request submission error:", error);
      const message = (error.message || "").toLowerCase();
      setRequestFormMessage(
        message.includes("active")
          ? "You already have an active loan request or outstanding loan. Please wait until it is resolved before submitting another request."
          : "Your loan request could not be submitted. Please try again.",
      );
      setRequestSubmitting(false);
      return;
    }

    setLoanRequestAmount("");
    setLoanRequestReason("");
    setRequestFormMessage(
      "Your loan request has been submitted successfully and is awaiting administrator review.",
    );
    setRequestSubmitting(false);
    setSummaryRefresh((current) => current + 1);
  };

  // Submit an order-based commodity request for the logged-in member
  const handleCommodityRequestSubmit = async (event) => {
    event.preventDefault();

    const requestedCommodity = commodityRequestName.trim();
    const quantity = Number(commodityRequestQuantity);

    if (!memberId) {
      setRequestFormMessage(
        "Your member profile could not be identified. Please sign in again.",
      );
      return;
    }

    if (!requestedCommodity || !Number.isInteger(quantity) || quantity < 1) {
      setRequestFormMessage("Enter an item description and a valid quantity.");
      return;
    }

    setRequestSubmitting(true);
    setRequestFormMessage("");

    const { error } = await supabase.from("commodity_requests").insert({
      member_id: memberId,
      commodity_id: null,
      requested_commodity: requestedCommodity,
      requested_quantity: quantity,
      status: "pending",
    });

    if (error) {
      console.error("Commodity request submission error:", error);
      const message = (error.message || "").toLowerCase();
      setRequestFormMessage(
        message.includes("active")
          ? "You already have an active commodity request. Please wait until it is resolved before submitting another request."
          : "Your commodity request could not be submitted. Please try again.",
      );
      setRequestSubmitting(false);
      return;
    }

    setCommodityRequestName("");
    setCommodityRequestQuantity("1");
    setRequestFormMessage(
      "Your commodity request has been submitted successfully and is awaiting administrator review.",
    );
    setRequestSubmitting(false);
    setSummaryRefresh((current) => current + 1);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  };

  const navigation = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "savings", label: "My Savings", icon: Wallet },
    { id: "loans", label: "My Loans", icon: HandCoins },
    { id: "commodities", label: "My Commodities", icon: ShoppingBag },
    { id: "requests", label: "Requests", icon: ClipboardList },
  ];

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      minimumFractionDigits: 2,
    }).format(Number(amount || 0));

  const formatDate = (date) => {
    if (!date) return "—";

    return new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString(
      "en-NG",
    );
  };

  const formatDateTime = (date) => {
    if (!date) return "—";
    return new Date(date).toLocaleDateString("en-NG");
  };

  // Savings calculations
  const completedContributions = savingsTransactions
    .filter(
      (transaction) =>
        transaction.transaction_type === "contribution" &&
        transaction.status === "completed",
    )
    .reduce((total, transaction) => total + Number(transaction.amount), 0);

  const completedWithdrawals = savingsTransactions
    .filter(
      (transaction) =>
        transaction.transaction_type === "withdrawal" &&
        transaction.status === "completed",
    )
    .reduce((total, transaction) => total + Number(transaction.amount), 0);

  // Loan repayment calculations
  const repaymentsByLoan = loanRepayments.reduce((totals, repayment) => {
    totals[repayment.loan_id] =
      (totals[repayment.loan_id] || 0) + Number(repayment.amount);

    return totals;
  }, {});

  const getLoanRepaid = (loanId) => repaymentsByLoan[loanId] || 0;

  const getLoanOutstanding = (loan) =>
    Math.max(0, Number(loan.approved_amount || 0) - getLoanRepaid(loan.id));

  const totalLoanRepaid = loanRepayments.reduce(
    (total, repayment) => total + Number(repayment.amount),
    0,
  );

  const totalLoanOutstanding = loans.reduce(
    (total, loan) => total + getLoanOutstanding(loan),
    0,
  );

  const activeLoansCount = loans.filter(
    (loan) => getLoanOutstanding(loan) > 0,
  ).length;

  // Commodity repayment calculations
  const repaymentsByCommodity = commodityRepayments.reduce(
    (totals, repayment) => {
      totals[repayment.commodity_request_id] =
        (totals[repayment.commodity_request_id] || 0) +
        Number(repayment.amount);

      return totals;
    },
    {},
  );

  const getCommodityRepaid = (requestId) =>
    repaymentsByCommodity[requestId] || 0;

  const getCommodityOutstanding = (request) => {
    if (!["issued", "repaying"].includes(request.status)) return 0;

    return Math.max(
      0,
      Number(request.total_cost || 0) - getCommodityRepaid(request.id),
    );
  };

  const activeCommodityStatuses = ["pending", "approved", "issued", "repaying"];

  const activeCommodityCount = commodityRequests.filter((request) =>
    activeCommodityStatuses.includes(request.status),
  ).length;

  const totalCommodityCost = commodityRequests
    .filter((request) =>
      ["approved", "issued", "repaying", "completed"].includes(request.status),
    )
    .reduce((total, request) => total + Number(request.total_cost || 0), 0);

  const totalCommodityRepaid = commodityRepayments.reduce(
    (total, repayment) => total + Number(repayment.amount),
    0,
  );

  const totalCommodityOutstanding = commodityRequests.reduce(
    (total, request) => total + getCommodityOutstanding(request),
    0,
  );

  // Independent pagination
  const paginate = (records, page) =>
    records.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const getTotalPages = (records) => Math.ceil(records.length / rowsPerPage);

  const renderPagination = (page, setPage, records) => {
    const totalPages = getTotalPages(records);

    if (totalPages <= 1) return null;

    return (
      <div className="pagination">
        <button
          className="btn-secondary"
          disabled={page === 1}
          onClick={() => setPage((current) => current - 1)}
        >
          Previous
        </button>

        <span>
          Page {page} of {totalPages}
        </span>

        <button
          className="btn-secondary"
          disabled={page === totalPages}
          onClick={() => setPage((current) => current + 1)}
        >
          Next
        </button>
      </div>
    );
  };

  if (loading) return <p>Loading member portal...</p>;

  // Savings page
  const renderSavings = () => (
    <div className="member-savings">
      <h2>My Savings</h2>
      <p>View your savings balance and transaction history.</p>

      {savingsLoading ? (
        <p>Loading your savings information...</p>
      ) : savingsError ? (
        <p className="error-message">{savingsError}</p>
      ) : (
        <>
          <div className="member-savings-cards">
            <div className="member-savings-card">
              <span>Current Savings Balance</span>
              <h3>{formatCurrency(savingsBalance)}</h3>
            </div>

            <div className="member-savings-card">
              <span>Total Contributions</span>
              <h3>{formatCurrency(completedContributions)}</h3>
            </div>

            <div className="member-savings-card">
              <span>Total Withdrawals</span>
              <h3>{formatCurrency(completedWithdrawals)}</h3>
            </div>

            <div className="member-savings-card">
              <span>Total Transactions</span>
              <h3>{savingsTransactions.length}</h3>
            </div>
          </div>

          <div className="member-savings-history">
            <h3>Savings Transaction History</h3>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th>Reference</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {paginate(savingsTransactions, savingsPage).length > 0 ? (
                    paginate(savingsTransactions, savingsPage).map(
                      (transaction) => (
                        <tr key={transaction.id}>
                          <td>{formatDate(transaction.transaction_date)}</td>
                          <td>
                            {transaction.transaction_type === "contribution"
                              ? "Contribution"
                              : "Withdrawal"}
                          </td>
                          <td>{transaction.description || "—"}</td>
                          <td>{transaction.reference || "—"}</td>
                          <td>{formatCurrency(transaction.amount)}</td>
                          <td>
                            <span
                              className={`status-badge ${transaction.status}`}
                            >
                              {transaction.status}
                            </span>
                          </td>
                        </tr>
                      ),
                    )
                  ) : (
                    <tr>
                      <td colSpan="6" className="empty-state">
                        No savings transactions found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(savingsPage, setSavingsPage, savingsTransactions)}
          </div>
        </>
      )}
    </div>
  );

  // Loans page
  const renderLoans = () => (
    <div className="member-loans">
      <h2>My Loans</h2>
      <p>View your loan requests, outstanding balances and repayments.</p>

      {loansLoading ? (
        <p>Loading your loan information...</p>
      ) : loansError ? (
        <p className="error-message">{loansError}</p>
      ) : (
        <>
          <div className="member-savings-cards">
            <div className="member-savings-card">
              <span>Active Loans</span>
              <h3>{activeLoansCount}</h3>
            </div>

            <div className="member-savings-card">
              <span>Total Loan Amount</span>
              <h3>
                {formatCurrency(
                  loans.reduce(
                    (total, loan) => total + Number(loan.approved_amount || 0),
                    0,
                  ),
                )}
              </h3>
            </div>

            <div className="member-savings-card">
              <span>Total Repaid</span>
              <h3>{formatCurrency(totalLoanRepaid)}</h3>
            </div>

            <div className="member-savings-card">
              <span>Outstanding Balance</span>
              <h3>{formatCurrency(totalLoanOutstanding)}</h3>
            </div>
          </div>

          <div className="member-savings-history">
            <h3>My Loan Requests</h3>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Request Date</th>
                    <th>Requested Amount</th>
                    <th>Approved Amount</th>
                    <th>Repayment Months</th>
                    <th>Reason</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {paginate(loanRequests, loanRequestPage).length > 0 ? (
                    paginate(loanRequests, loanRequestPage).map((request) => (
                      <tr key={request.id}>
                        <td>{formatDateTime(request.created_at)}</td>
                        <td>{formatCurrency(request.requested_amount)}</td>
                        <td>
                          {request.approved_amount == null
                            ? "—"
                            : formatCurrency(request.approved_amount)}
                        </td>
                        <td>{request.repayment_months ?? "—"}</td>
                        <td>{request.reason || "—"}</td>
                        <td>
                          <span className={`status-badge ${request.status}`}>
                            {request.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="empty-state">
                        No loan requests found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(
              loanRequestPage,
              setLoanRequestPage,
              loanRequests,
            )}
          </div>

          <div className="member-savings-history">
            <h3>My Loan Records</h3>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Loan Date</th>
                    <th>Approved Amount</th>
                    <th>Total Repaid</th>
                    <th>Outstanding Balance</th>
                    <th>Repayment Months</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {paginate(loans, loanRecordPage).length > 0 ? (
                    paginate(loans, loanRecordPage).map((loan) => (
                      <tr key={loan.id}>
                        <td>
                          {formatDateTime(loan.disbursed_at || loan.created_at)}
                        </td>
                        <td>{formatCurrency(loan.approved_amount)}</td>
                        <td>{formatCurrency(getLoanRepaid(loan.id))}</td>
                        <td>{formatCurrency(getLoanOutstanding(loan))}</td>
                        <td>{loan.repayment_months ?? "—"}</td>
                        <td>
                          <span className={`status-badge ${loan.status}`}>
                            {loan.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="empty-state">
                        No loan records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(loanRecordPage, setLoanRecordPage, loans)}
          </div>

          <div className="member-savings-history">
            <h3>Loan Repayment History</h3>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Payment Date</th>
                    <th>Loan Amount</th>
                    <th>Amount Repaid</th>
                    <th>Payroll Period</th>
                    <th>Reference</th>
                  </tr>
                </thead>

                <tbody>
                  {paginate(loanRepayments, loanRepaymentPage).length > 0 ? (
                    paginate(loanRepayments, loanRepaymentPage).map(
                      (repayment) => {
                        const relatedLoan = loans.find(
                          (loan) => loan.id === repayment.loan_id,
                        );

                        return (
                          <tr key={repayment.id}>
                            <td>{formatDate(repayment.payment_date)}</td>
                            <td>
                              {formatCurrency(relatedLoan?.approved_amount)}
                            </td>
                            <td>{formatCurrency(repayment.amount)}</td>
                            <td>{repayment.payroll_period || "—"}</td>
                            <td>{repayment.reference || "—"}</td>
                          </tr>
                        );
                      },
                    )
                  ) : (
                    <tr>
                      <td colSpan="5" className="empty-state">
                        No loan repayments found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(
              loanRepaymentPage,
              setLoanRepaymentPage,
              loanRepayments,
            )}
          </div>
        </>
      )}
    </div>
  );

  // Commodities page
  const renderCommodities = () => (
    <div className="member-commodities">
      <h2>My Commodities</h2>
      <p>View your commodity requests, approved orders and repayments.</p>

      {commoditiesLoading ? (
        <p>Loading your commodity information...</p>
      ) : commoditiesError ? (
        <p className="error-message">{commoditiesError}</p>
      ) : (
        <>
          <div className="member-savings-cards">
            <div className="member-savings-card">
              <span>Total Requests</span>
              <h3>{commodityRequests.length}</h3>
            </div>

            <div className="member-savings-card">
              <span>Active Requests</span>
              <h3>{activeCommodityCount}</h3>
            </div>

            <div className="member-savings-card">
              <span>Total Commodity Cost</span>
              <h3>{formatCurrency(totalCommodityCost)}</h3>
            </div>

            <div className="member-savings-card">
              <span>Total Repaid</span>
              <h3>{formatCurrency(totalCommodityRepaid)}</h3>
            </div>

            <div className="member-savings-card">
              <span>Outstanding Balance</span>
              <h3>{formatCurrency(totalCommodityOutstanding)}</h3>
            </div>
          </div>

          {/* Commodity Request History */}
          <div className="member-savings-history">
            <h3>My Commodity Requests</h3>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Request Date</th>
                    <th>Requested Commodity</th>
                    <th>Requested Quantity</th>
                    <th>Approved Quantity</th>
                    <th>Unit Price</th>
                    <th>Total Cost</th>
                    <th>Repayment Months</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {paginate(commodityRequests, commodityRequestPage).length >
                  0 ? (
                    paginate(commodityRequests, commodityRequestPage).map(
                      (request) => (
                        <tr key={request.id}>
                          <td>{formatDateTime(request.created_at)}</td>
                          <td>{request.requested_commodity || "—"}</td>
                          <td>{request.requested_quantity ?? "—"}</td>
                          <td>{request.approved_quantity ?? "—"}</td>
                          <td>
                            {request.approved_unit_price == null
                              ? "—"
                              : formatCurrency(request.approved_unit_price)}
                          </td>
                          <td>
                            {request.total_cost == null
                              ? "—"
                              : formatCurrency(request.total_cost)}
                          </td>
                          <td>{request.repayment_months ?? "—"}</td>
                          <td>
                            <span className={`status-badge ${request.status}`}>
                              {request.status}
                            </span>
                          </td>
                        </tr>
                      ),
                    )
                  ) : (
                    <tr>
                      <td colSpan="8" className="empty-state">
                        No commodity requests found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(
              commodityRequestPage,
              setCommodityRequestPage,
              commodityRequests,
            )}
          </div>

          {/* Commodity Repayment History */}
          <div className="member-savings-history">
            <h3>Commodity Repayment History</h3>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Payment Date</th>
                    <th>Requested Commodity</th>
                    <th>Total Cost</th>
                    <th>Amount Repaid</th>
                    <th>Payroll Period</th>
                    <th>Reference</th>
                  </tr>
                </thead>

                <tbody>
                  {paginate(commodityRepayments, commodityRepaymentPage)
                    .length > 0 ? (
                    paginate(commodityRepayments, commodityRepaymentPage).map(
                      (repayment) => {
                        const relatedRequest = commodityRequests.find(
                          (request) =>
                            request.id === repayment.commodity_request_id,
                        );

                        return (
                          <tr key={repayment.id}>
                            <td>{formatDate(repayment.payment_date)}</td>
                            <td>
                              {relatedRequest?.requested_commodity || "—"}
                            </td>
                            <td>
                              {formatCurrency(relatedRequest?.total_cost)}
                            </td>
                            <td>{formatCurrency(repayment.amount)}</td>
                            <td>{repayment.payroll_period || "—"}</td>
                            <td>{repayment.reference || "—"}</td>
                          </tr>
                        );
                      },
                    )
                  ) : (
                    <tr>
                      <td colSpan="6" className="empty-state">
                        No commodity repayments found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination(
              commodityRepaymentPage,
              setCommodityRepaymentPage,
              commodityRepayments,
            )}
          </div>
        </>
      )}
    </div>
  );

  // Requests page
  const resetRequestForm = () => {
    setActiveRequestType("");
    setRequestFormMessage("");
    setWithdrawalRequestAmount("");
    setWithdrawalRequestReason("");
  };

  const renderRequests = () => (
    <div className="member-requests">
      <h2>Requests</h2>
      <p>Choose the type of request you want to submit.</p>

      {!activeRequestType ? (
        <div className="member-request-options">
          <button
            type="button"
            className="member-request-option"
            onClick={() => {
              setActiveRequestType("withdrawal");
              setRequestFormMessage("");
            }}
          >
            <Wallet size={26} />
            <span>Savings Withdrawal Request</span>
            <small>Request a withdrawal from your cooperative savings.</small>
          </button>

          <button
            type="button"
            className="member-request-option"
            onClick={() => {
              setActiveRequestType("loan");
              setRequestFormMessage("");
            }}
          >
            <HandCoins size={26} />
            <span>Loan Request</span>
            <small>Request a loan from the cooperative.</small>
          </button>

          <button
            type="button"
            className="member-request-option"
            onClick={() => {
              setActiveRequestType("commodity");
              setRequestFormMessage("");
            }}
          >
            <ShoppingBag size={26} />
            <span>Commodity Request</span>
            <small>Request an item through the cooperative.</small>
          </button>
        </div>
      ) : (
        <div className="member-request-form-section">
          <button
            type="button"
            className="btn-secondary member-request-back"
            onClick={resetRequestForm}
          >
            <ArrowLeft size={16} />
            Back to request types
          </button>

          {activeRequestType === "withdrawal" ? (
            <div className="member-request-form">
              <h3>Savings Withdrawal Request</h3>
              <p>
                Enter the amount you would like to withdraw. Your request will
                be reviewed by the cooperative administrator. Your savings
                balance will only be reduced after the withdrawal payment is
                confirmed.
              </p>

              <form onSubmit={handleWithdrawalRequestSubmit}>
                <div className="form-group">
                  <label htmlFor="withdrawal-request-amount">
                    Withdrawal Amount (₦)
                  </label>
                  <input
                    id="withdrawal-request-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={withdrawalRequestAmount}
                    onChange={(event) => {
                      setWithdrawalRequestAmount(event.target.value);
                      setRequestFormMessage("");
                    }}
                    placeholder="Enter withdrawal amount"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="withdrawal-request-reason">
                    Reason for Withdrawal (Optional)
                  </label>
                  <textarea
                    id="withdrawal-request-reason"
                    rows="4"
                    value={withdrawalRequestReason}
                    onChange={(event) => {
                      setWithdrawalRequestReason(event.target.value);
                      setRequestFormMessage("");
                    }}
                    placeholder="Enter a reason for your withdrawal"
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={requestSubmitting}
                >
                  {requestSubmitting
                    ? "Submitting..."
                    : "Submit Withdrawal Request"}
                </button>
              </form>
            </div>
          ) : activeRequestType === "loan" ? (
            <div className="member-request-form">
              <h3>Loan Request</h3>
              <p>
                Enter the amount you would like to request and explain the
                purpose of the loan. Your request will be reviewed by the
                cooperative administrator.
              </p>

              <form onSubmit={handleLoanRequestSubmit}>
                <div className="form-group">
                  <label htmlFor="loan-request-amount">
                    Requested Amount (₦)
                  </label>
                  <input
                    id="loan-request-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    value={loanRequestAmount}
                    onChange={(event) => {
                      setLoanRequestAmount(event.target.value);
                      setRequestFormMessage("");
                    }}
                    placeholder="Enter requested amount"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="loan-request-reason">
                    Reason for Request
                  </label>
                  <textarea
                    id="loan-request-reason"
                    rows="4"
                    value={loanRequestReason}
                    onChange={(event) => {
                      setLoanRequestReason(event.target.value);
                      setRequestFormMessage("");
                    }}
                    placeholder="Explain why you need the loan"
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={requestSubmitting}
                >
                  {requestSubmitting ? "Submitting..." : "Submit Loan Request"}
                </button>
              </form>
            </div>
          ) : activeRequestType === "commodity" ? (
            <div className="member-request-form">
              <h3>Commodity Request</h3>
              <p>
                Describe the item you want the cooperative to obtain and enter
                the quantity required. The cooperative will review your request.
              </p>

              <form onSubmit={handleCommodityRequestSubmit}>
                <div className="form-group">
                  <label htmlFor="commodity-request-name">
                    Commodity / Item Description
                  </label>
                  <input
                    id="commodity-request-name"
                    type="text"
                    value={commodityRequestName}
                    onChange={(event) => {
                      setCommodityRequestName(event.target.value);
                      setRequestFormMessage("");
                    }}
                    placeholder="Describe the item you want"
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="commodity-request-quantity">Quantity</label>
                  <input
                    id="commodity-request-quantity"
                    type="number"
                    min="1"
                    step="1"
                    value={commodityRequestQuantity}
                    onChange={(event) => {
                      setCommodityRequestQuantity(event.target.value);
                      setRequestFormMessage("");
                    }}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn-primary"
                  disabled={requestSubmitting}
                >
                  {requestSubmitting
                    ? "Submitting..."
                    : "Submit Commodity Request"}
                </button>
              </form>
            </div>
          ) : null}

          {requestFormMessage && (
            <p className="request-form-notice" role="status">
              {requestFormMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );

  const renderContent = () => {
    switch (activePage) {
      case "savings":
        return renderSavings();

      case "loans":
        return renderLoans();

      case "commodities":
        return renderCommodities();

      case "requests":
        return renderRequests();

      default:
        return (
          <>
            <h2>Welcome, {member?.full_name || "Member"}</h2>
            <p>Membership ID: {member?.membership_id || "Not available"}</p>
            <p>Department: {member?.department || "Not available"}</p>

            <div className="member-dashboard-overview">
              <h3>Dashboard Overview</h3>
              <p>Your cooperative account at a glance.</p>

              {dashboardSummaryLoading ? (
                <p>Loading your account summary...</p>
              ) : dashboardSummaryError ? (
                <p className="error-message">{dashboardSummaryError}</p>
              ) : (
                <div className="member-savings-cards">
                  <div className="member-savings-card">
                    <span>Savings Balance</span>
                    <h3>{formatCurrency(dashboardSummary.savingsBalance)}</h3>
                  </div>

                  <div className="member-savings-card">
                    <span>Outstanding Loan Balance</span>
                    <h3>{formatCurrency(dashboardSummary.loanOutstanding)}</h3>
                  </div>

                  <div className="member-savings-card">
                    <span>Outstanding Commodity Balance</span>
                    <h3>
                      {formatCurrency(dashboardSummary.commodityOutstanding)}
                    </h3>
                  </div>

                  <div className="member-savings-card">
                    <span>Pending Requests</span>
                    <h3>{dashboardSummary.pendingRequests}</h3>
                  </div>
                </div>
              )}
            </div>
          </>
        );
    }
  };

  return (
    <div className="member-portal">
      <header className="member-header">
        <div>
          <h1>CoopLedger</h1>
          <p>Cooperative Member Portal</p>
        </div>

        <button
          type="button"
          className="member-menu-toggle"
          onClick={() => setMobileMenuOpen((current) => !current)}
          aria-label={
            mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"
          }
          aria-expanded={mobileMenuOpen}
          aria-controls="member-sidebar"
        >
          {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </header>

      <div className="member-layout">
        <aside
          id="member-sidebar"
          className={`member-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}
        >
          <div className="member-sidebar-title">MEMBER MENU</div>

          <nav className="member-navigation">
            {navigation.map((nav) => {
              const Icon = nav.icon;

              return (
                <button
                  key={nav.id}
                  className={`member-nav-item ${
                    activePage === nav.id ? "active" : ""
                  }`}
                  onClick={() => {
                    setActivePage(nav.id);
                    setMobileMenuOpen(false);

                    if (nav.id !== "requests") resetRequestForm();
                  }}
                >
                  <Icon size={19} />
                  <span>{nav.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="member-sidebar-bottom">
            <button className="member-nav-item" onClick={handleLogout}>
              <LogOut size={19} />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        <main className="member-content">{renderContent()}</main>
      </div>
    </div>
  );
}

export default MemberDashboard;

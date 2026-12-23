import { useEffect, useState } from "react";
import { supabase } from "../../supabase";
import Pagination from "../components/Pagination.jsx";

function Dashboard() {
  const [stats, setStats] = useState({
    totalMembers: 0,
    activeMembers: 0,
    savingsBalance: 0,
    activeLoans: 0,
    outstandingLoans: 0,
    outstandingCommodity: 0,
    pendingRequests: 0,
    pendingPayroll: 0,
  });

  const [activities, setActivities] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const formatMoney = (amount) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleString("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedActivities = activities.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      setError("");

      try {
        const [
          membersResult,
          activeMembersResult,
          savingsResult,
          loansResult,
          loanRepaymentsResult,
          loanRequestsResult,
          commodityRequestsResult,
          commodityRepaymentsResult,
          payrollResult,
          activitiesResult,
        ] = await Promise.all([
          supabase.from("members").select("id", { count: "exact", head: true }),

          supabase
            .from("members")
            .select("id", { count: "exact", head: true })
            .eq("status", "active"),

          supabase
            .from("savings_transactions")
            .select("amount, transaction_type, status")
            .eq("status", "completed"),

          supabase.from("loans").select("id, approved_amount, status"),

          supabase.from("loan_repayments").select("loan_id, amount"),

          supabase.from("loan_requests").select("id").eq("status", "pending"),

          supabase.from("commodity_requests").select("id, total_cost, status"),

          supabase
            .from("commodity_repayments")
            .select("commodity_request_id, amount"),

          supabase
            .from("payroll_imports")
            .select("id")
            .eq("status", "previewed"),

          supabase
            .from("audit_logs")
            .select("id, action, table_name, description, created_at")
            .order("created_at", { ascending: false })
            .limit(100),
        ]);

        const results = [
          membersResult,
          activeMembersResult,
          savingsResult,
          loansResult,
          loanRepaymentsResult,
          loanRequestsResult,
          commodityRequestsResult,
          commodityRepaymentsResult,
          payrollResult,
          activitiesResult,
        ];

        const failedResult = results.find((result) => result.error);

        if (failedResult) {
          throw failedResult.error;
        }

        // Calculate savings balance.
        const savingsBalance = (savingsResult.data || []).reduce(
          (total, transaction) => {
            const amount = Number(transaction.amount) || 0;

            if (transaction.transaction_type === "contribution") {
              return total + amount;
            }

            if (transaction.transaction_type === "withdrawal") {
              return total - amount;
            }

            return total;
          },
          0,
        );

        // Calculate active loans and outstanding loan balance.
        const activeLoanRecords = (loansResult.data || []).filter((loan) =>
          ["disbursed", "repaying"].includes(loan.status),
        );

        const loanRepayments = loanRepaymentsResult.data || [];

        const activeLoans = activeLoanRecords.length;

        const outstandingLoans = activeLoanRecords.reduce((total, loan) => {
          const repaid = loanRepayments
            .filter((repayment) => repayment.loan_id === loan.id)
            .reduce(
              (sum, repayment) => sum + (Number(repayment.amount) || 0),
              0,
            );

          const outstanding = (Number(loan.approved_amount) || 0) - repaid;

          return total + Math.max(0, outstanding);
        }, 0);

        // Calculate outstanding commodity repayments.
        const commodityRepayments = commodityRepaymentsResult.data || [];

        const activeCommodityRequests = (
          commodityRequestsResult.data || []
        ).filter((request) => ["issued", "repaying"].includes(request.status));

        const outstandingCommodity = activeCommodityRequests.reduce(
          (total, request) => {
            const repaid = commodityRepayments
              .filter(
                (repayment) => repayment.commodity_request_id === request.id,
              )
              .reduce(
                (sum, repayment) => sum + (Number(repayment.amount) || 0),
                0,
              );

            return (
              total + Math.max(0, (Number(request.total_cost) || 0) - repaid)
            );
          },
          0,
        );

        // Calculate pending requests.
        const pendingRequests =
          (loanRequestsResult.data || []).length +
          (commodityRequestsResult.data || []).filter(
            (request) => request.status === "pending",
          ).length;

        // Update dashboard statistics.
        setStats({
          totalMembers: membersResult.count || 0,
          activeMembers: activeMembersResult.count || 0,
          savingsBalance,
          activeLoans,
          outstandingLoans,
          outstandingCommodity,
          pendingRequests,
          pendingPayroll: (payrollResult.data || []).length,
        });

        setActivities(activitiesResult.data || []);
        setCurrentPage(1);
      } catch (err) {
        console.error("Dashboard loading error:", err);
        setError(err.message || "Unable to load dashboard information.");
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  return (
    <div className="dashboard-page">
      {/* Page Header */}
      <div className="page-header">
        <h1>Dashboard Overview</h1>
        <p>Here is an overview of your cooperative activities.</p>
      </div>

      {error && <div className="error-message">{error}</div>}

      {loading ? (
        <p>Loading dashboard information...</p>
      ) : (
        <>
          {/* Main Statistics */}
          <div className="stats-grid">
            <div className="stat-card">
              <h3>Total Members</h3>
              <h2>{stats.totalMembers}</h2>
              <p>{stats.activeMembers} active members</p>
            </div>

            <div className="stat-card">
              <h3>Savings Balance</h3>
              <h2>{formatMoney(stats.savingsBalance)}</h2>
            </div>

            <div className="stat-card">
              <h3>Active Loans</h3>
              <h2>{stats.activeLoans}</h2>
              <p>{formatMoney(stats.outstandingLoans)} outstanding</p>
            </div>

            <div className="stat-card">
              <h3>Pending Requests</h3>
              <h2>{stats.pendingRequests}</h2>
            </div>
          </div>

          {/* Financial Overview */}
          <div className="dashboard-section">
            <div className="section-header">
              <h2>Financial Overview</h2>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <h3>Total Savings</h3>
                <h2>{formatMoney(stats.savingsBalance)}</h2>
              </div>

              <div className="stat-card">
                <h3>Outstanding Loans</h3>
                <h2>{formatMoney(stats.outstandingLoans)}</h2>
              </div>

              <div className="stat-card">
                <h3>Outstanding Commodity</h3>
                <h2>{formatMoney(stats.outstandingCommodity)}</h2>
              </div>
            </div>
          </div>

          {/* Pending Actions */}
          <div className="dashboard-section">
            <div className="section-header">
              <h2>Pending Actions</h2>
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <h3>Pending Loan and Commodity Requests</h3>
                <h2>{stats.pendingRequests}</h2>
              </div>

              <div className="stat-card">
                <h3>Payroll Imports Awaiting Approval</h3>
                <h2>{stats.pendingPayroll}</h2>
              </div>
            </div>
          </div>

          {/* Recent Activities */}
          <div className="dashboard-section">
            <div className="section-header">
              <h2>Recent Activities</h2>
            </div>

            {activities.length === 0 ? (
              <p>No recent activities found.</p>
            ) : (
              <>
                <div className="table-container">
                  <table className="dashboard-activity-table">
                    <thead>
                      <tr>
                        <th>Activity</th>
                        <th>Action</th>
                        <th>Date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {paginatedActivities.map((activity) => {
                        const tableNames = {
                          members: "Member",
                          savings_transactions: "Savings Transaction",
                          loans: "Loan",
                          loan_requests: "Loan Request",
                          loan_repayments: "Loan Repayment",
                          commodity_requests: "Commodity Request",
                          commodity_repayments: "Commodity Repayment",
                          payroll_imports: "Payroll Import",
                          payroll_import_records: "Payroll Records",
                        };

                        const actionNames = {
                          INSERT: "Created",
                          UPDATE: "Updated",
                          DELETE: "Deleted",
                        };

                        return (
                          <tr key={activity.id}>
                            <td>
                              {tableNames[activity.table_name] ||
                                activity.table_name}
                            </td>

                            <td>
                              {actionNames[activity.action] || activity.action}
                            </td>

                            <td>{formatDate(activity.created_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={currentPage}
                  totalItems={activities.length}
                  itemsPerPage={itemsPerPage}
                  onPageChange={setCurrentPage}
                />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default Dashboard;

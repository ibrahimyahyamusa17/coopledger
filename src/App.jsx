import { Routes, Route, Navigate } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import ProtectedRoute from "./components/ProtectedRoute";

import Dashboard from "./pages/Dashboard";
import Members from "./pages/Members";
import Login from "./pages/Login";
import Savings from "./pages/Savings";
import Reports from "./pages/Reports";
import Payroll from "./pages/Payroll";
import Loans from "./pages/Loans";
import Commodity from "./pages/Commodity";
import ChangePassword from "./pages/ChangePassword";
import MemberProtectedRoute from "./components/MemberProtectedRoute";
import MemberDashboard from "./pages/MemberDashboard";

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/change-password" element={<ChangePassword />} />
      <Route
        path="/member/*"
        element={
          <MemberProtectedRoute>
            <MemberDashboard />
          </MemberProtectedRoute>
        }
      />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      <Route
        path="/*"
        element={
          <ProtectedRoute>
            <div className="app-layout">
              <Sidebar />

              <div className="main-content">
                <Header />

                <main className="dashboard-content">
                  <Routes>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/members" element={<Members />} />
                    <Route path="/savings" element={<Savings />} />
                    <Route path="/reports" element={<Reports />} />
                    <Route path="/payroll" element={<Payroll />} />
                    <Route path="/loans" element={<Loans />} />
                    <Route path="/commodity" element={<Commodity />} />
                  </Routes>
                </main>
              </div>
            </div>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default App;

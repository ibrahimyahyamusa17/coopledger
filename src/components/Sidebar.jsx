import { NavLink } from "react-router-dom";

function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2>CoopLedger</h2>
        <p>Cooperative Management</p>
      </div>

      <nav>
        <NavLink to="/dashboard">Dashboard</NavLink>
        <NavLink to="/members">Members</NavLink>
        <NavLink to="/savings">Savings</NavLink>
        <NavLink to="/loans">Loans</NavLink>
        <NavLink to="/commodity">Commodity</NavLink>
        <NavLink to="/payroll">Payroll</NavLink>
        <NavLink to="/reports">Reports</NavLink>
        {/*<NavLink to="/settings">Settings</NavLink>*/}
      </nav>
    </aside>
  );
}

export default Sidebar;

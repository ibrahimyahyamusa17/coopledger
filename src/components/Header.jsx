import { useNavigate } from "react-router-dom";
import { supabase } from "../../supabase";

function Header() {
  const navigate = useNavigate();

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert(error.message);
      return;
    }

    navigate("/login");
  };

  return (
    <header className="header">
      <div>
        <h2>Management System</h2>
        <p>Welcome to CoopLedger Cooperative Management System</p>
      </div>

      <div className="admin-profile">
        <span>Administrator</span>

        <button onClick={handleLogout}>Logout</button>
      </div>
    </header>
  );
}

export default Header;

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../supabase";

function ChangePassword() {
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    const { data, error: functionError } = await supabase.functions.invoke(
      "manage-member-account",
      {
        body: {
          action: "change_password",
          new_password: password,
        },
      },
    );

    if (functionError) {
      let message = functionError.message;

      if (functionError.context) {
        try {
          const response = await functionError.context.clone().json();
          message = response.error || message;
        } catch {
          // Keep the original error message.
        }
      }

      setError(message);
      setLoading(false);
      return;
    }

    if (data?.must_change_password !== false) {
      setError("Could not verify password change. Please try again.");
      setLoading(false);
      return;
    }

    // Sign out so the next login receives fresh app_metadata.
    await supabase.auth.signOut();

    navigate("/login", {
      replace: true,
      state: {
        message:
          "Password changed successfully. Please sign in with your new password.",
      },
    });
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>CoopLedger</h1>
        <p>Cooperative Management System</p>

        <h2>Change Your Password</h2>

        <p>
          You must create a new password before accessing your member account.
        </p>

        <form onSubmit={handleSubmit}>
          <label>New Password</label>

          <div className="password-input-wrapper">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Enter new password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          <label>Confirm New Password</label>

          <div className="password-input-wrapper">
            <input
              type={showConfirmPassword ? "text" : "password"}
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
            />

            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              {showConfirmPassword ? "Hide" : "Show"}
            </button>
          </div>

          {error && <p className="login-error">{error}</p>}

          <button type="submit" disabled={loading}>
            {loading ? "Updating Password..." : "Change Password"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default ChangePassword;

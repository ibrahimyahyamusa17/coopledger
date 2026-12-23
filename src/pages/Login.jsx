import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../../supabase";

function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      let user;

      // Email login uses Supabase Auth directly.
      if (identifier.trim().includes("@")) {
        const { data, error: authError } =
          await supabase.auth.signInWithPassword({
            email: identifier.trim().toLowerCase(),
            password,
          });

        if (authError || !data.user) {
          setError("Invalid login details. Please try again.");
          setLoading(false);
          return;
        }

        user = data.user;
      } else {
        // Phone and IPPIS login use the member-login function.
        const { data, error: functionError } = await supabase.functions.invoke(
          "member-login",
          {
            body: {
              identifier: identifier.trim(),
              password,
            },
          },
        );

        if (functionError || !data?.session) {
          let message = "Invalid login details. Please try again.";

          if (functionError?.context) {
            try {
              const response = await functionError.context.clone().json();

              message = response.error || message;
            } catch {
              // Keep the generic error.
            }
          }

          setError(message);
          setLoading(false);
          return;
        }

        const { data: sessionData, error: sessionError } =
          await supabase.auth.setSession(data.session);

        if (sessionError || !sessionData.user) {
          setError("Could not establish your login session.");
          setLoading(false);
          return;
        }

        user = sessionData.user;
      }

      // Check the user's assigned role.
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profileError || !profile) {
        await supabase.auth.signOut();
        setError("Your account profile could not be verified.");
        setLoading(false);
        return;
      }

      if (profile.role === "admin") {
        navigate("/dashboard", { replace: true });
      } else if (profile.role === "member") {
        if (user.app_metadata?.must_change_password === true) {
          navigate("/change-password", { replace: true });
        } else {
          navigate("/member", { replace: true });
        }
      } else {
        await supabase.auth.signOut();
        setError("Your account does not have valid access.");
      }
    } catch (err) {
      console.error("Login error:", err);
      setError("An unexpected error occurred. Please try again.");
    }

    setLoading(false);
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>CoopLedger</h1>
        <p>Cooperative Management System</p>

        <h2>Account Login</h2>

        {location.state?.message && (
          <p className="login-success">{location.state.message}</p>
        )}

        <form onSubmit={handleLogin}>
          <label>Email, Phone Number or IPPIS</label>

          <input
            type="text"
            placeholder="Enter email, phone or IPPIS"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />

          <label>Password</label>

          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <p className="login-error">{error}</p>}

          <button type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default Login;

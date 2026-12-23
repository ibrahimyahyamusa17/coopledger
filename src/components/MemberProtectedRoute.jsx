import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../../supabase";

function MemberProtectedRoute({ children }) {
  const [loading, setLoading] = useState(true);
  const [isMember, setIsMember] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);

  useEffect(() => {
    const checkMember = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;

      if (!user) {
        setLoading(false);
        return;
      }

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (error || profile?.role !== "member") {
        await supabase.auth.signOut();
        setLoading(false);
        return;
      }

      setIsMember(true);
      setMustChangePassword(user.app_metadata?.must_change_password === true);

      setLoading(false);
    };

    checkMember();
  }, []);

  if (loading) {
    return <p>Checking member access...</p>;
  }

  if (!isMember) {
    return <Navigate to="/login" replace />;
  }

  if (mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  return children;
}

export default MemberProtectedRoute;

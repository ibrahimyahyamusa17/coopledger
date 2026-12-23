
import { createClient } from "@supabase/supabase-js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(
  data: Record<string, unknown>,
  status = 200,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
    },
  });
}

function normalizeNigerianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");

  if (digits.length === 11 && digits.startsWith("0")) {
    return `+234${digits.slice(1)}`;
  }

  if (digits.length === 13 && digits.startsWith("234")) {
    return `+${digits}`;
  }

  if (digits.length === 10) {
    return `+234${digits}`;
  }

  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      console.error("Required Supabase environment variables are missing.");

      return jsonResponse(
        { error: "Login service is temporarily unavailable." },
        500,
      );
    }

    const body = await req.json();
    const { identifier, password } = body;

    if (
      typeof identifier !== "string" ||
      typeof password !== "string" ||
      !identifier.trim() ||
      !password
    ) {
      return jsonResponse(
        { error: "Enter your login details." },
        400,
      );
    }

    const loginIdentifier = identifier.trim();
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Determine the type of login identifier.
    let memberQuery = admin
      .from("members")
      .select("id, email, status");

    if (loginIdentifier.includes("@")) {
      memberQuery = memberQuery.eq(
        "email",
        loginIdentifier.toLowerCase(),
      );
    } else if (/^[+\d\s()-]+$/.test(loginIdentifier)) {
  const normalizedPhone = normalizeNigerianPhone(loginIdentifier);

  if (!normalizedPhone) {
    return jsonResponse(
      { error: "Unable to sign in. Check your details and try again." },
      401,
    );
  }

  memberQuery = memberQuery.eq(
    "phone_number",
    normalizedPhone,
      );
    } else {
      memberQuery = memberQuery.ilike(
        "ippis_number",
        loginIdentifier,
      );
    }

    const { data: member, error: memberError } =
      await memberQuery.maybeSingle();

    if (memberError) {
      console.error("Member login lookup error:", memberError);

      return jsonResponse(
        { error: "Unable to sign in. Check your details and try again." },
        401,
      );
    }

    if (!member || member.status !== "active" || !member.email) {
      return jsonResponse(
        { error: "Unable to sign in. Check your details and try again." },
        401,
      );
    }

    // Confirm that this member has a linked member profile.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role")
      .eq("member_id", member.id)
      .maybeSingle();

    if (
      profileError ||
      !profile ||
      profile.role !== "member"
    ) {
      return jsonResponse(
        { error: "Unable to sign in. Check your details and try again." },
        401,
      );
    }

    // Verify the password through Supabase Auth.
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: authData, error: authError } =
      await authClient.auth.signInWithPassword({
        email: member.email.trim().toLowerCase(),
        password,
      });

    if (
      authError ||
      !authData.user ||
      !authData.session ||
      authData.user.id !== profile.id
    ) {
      return jsonResponse(
        { error: "Unable to sign in. Check your details and try again." },
        401,
      );
    }

    return jsonResponse({
      message: "Login successful.",
      session: authData.session,
      must_change_password:
        authData.user.app_metadata?.must_change_password === true,
    });
  } catch (error) {
    console.error("Member login error:", error);

    return jsonResponse(
      { error: "An unexpected login error occurred." },
      500,
    );
  }
});

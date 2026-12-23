
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";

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

function generateTemporaryPassword() {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";

  const randomValues = crypto.getRandomValues(new Uint32Array(24));

  return Array.from(randomValues)
    .map((value) => chars[value % chars.length])
    .join("");
}

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }

    if (req.method !== "POST") {
      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    try {
      // Verify the signed-in user.
      const { data: authData, error: authError } =
        await ctx.supabase.auth.getUser();

      if (authError || !authData.user) {
        return jsonResponse(
          { error: "Authentication required." },
          401,
        );
      }

      const body = await req.json();
      const { action } = body;
      const admin = ctx.supabaseAdmin;

      // MEMBER: Change first-login password.
      if (action === "change_password") {
        const user = authData.user;

        const { data: memberProfile, error: memberProfileError } =
          await admin
            .from("profiles")
            .select("id, role")
            .eq("id", user.id)
            .maybeSingle();

        if (
          memberProfileError ||
          !memberProfile ||
          memberProfile.role !== "member"
        ) {
          return jsonResponse(
            { error: "Member account required." },
            403,
          );
        }

        if (user.app_metadata?.must_change_password !== true) {
          return jsonResponse(
            { error: "A first-login password change is not required." },
            400,
          );
        }

        const { new_password } = body;

        if (
          typeof new_password !== "string" ||
          new_password.length < 8
        ) {
          return jsonResponse(
            { error: "Password must contain at least 8 characters." },
            400,
          );
        }

        const { error: passwordUpdateError } =
          await admin.auth.admin.updateUserById(user.id, {
            password: new_password,
            app_metadata: {
              ...(user.app_metadata ?? {}),
              must_change_password: false,
            },
          });

        if (passwordUpdateError) {
          console.error(
            "Password update error:",
            passwordUpdateError,
          );

          return jsonResponse(
            { error: "Could not update your password. Please try again." },
            400,
          );
        }

        return jsonResponse({
          success: true,
          message: "Password changed successfully.",
          must_change_password: false,
        });
      }

      // Verify administrator access for all remaining actions.
      const { data: adminProfile, error: profileError } =
        await ctx.supabase
          .from("profiles")
          .select("id, role")
          .eq("id", authData.user.id)
          .maybeSingle();

      if (
        profileError ||
        !adminProfile ||
        adminProfile.role !== "admin"
      ) {
        return jsonResponse(
          { error: "Administrator access required." },
          403,
        );
      }

      // ADMIN: Test authentication.
      if (action === "test") {
        return jsonResponse({
          success: true,
          message: "Administrator authentication successful.",
          ready: true,
        });
      }

      // ADMIN: Reset an existing member's password.
      if (action === "reset") {
        const { member_id } = body;

        if (
          typeof member_id !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(member_id)
        ) {
          return jsonResponse(
            { error: "A valid member ID is required." },
            400,
          );
        }

        // Find the member.
        const { data: member, error: memberError } = await admin
          .from("members")
          .select("id, full_name, membership_id, status")
          .eq("id", member_id)
          .maybeSingle();

        if (memberError || !member) {
          return jsonResponse(
            { error: "Member record not found." },
            404,
          );
        }

        if (member.status !== "active") {
          return jsonResponse(
            { error: "Only active members can receive password resets." },
            400,
          );
        }

        // Find the member's linked login profile.
        const { data: memberProfile, error: memberProfileError } =
          await admin
            .from("profiles")
            .select("id, member_id, role")
            .eq("member_id", member.id)
            .maybeSingle();

        if (memberProfileError) {
          console.error(
            "Member profile lookup error:",
            memberProfileError,
          );

          return jsonResponse(
            { error: "Could not verify the member's login account." },
            500,
          );
        }

        if (
          !memberProfile ||
          memberProfile.role !== "member"
        ) {
          return jsonResponse(
            { error: "This member does not have a valid login account." },
            404,
          );
        }

        // Confirm the linked Auth account exists.
        const { data: authUserData, error: authUserError } =
          await admin.auth.admin.getUserById(memberProfile.id);

        if (authUserError || !authUserData.user) {
          console.error("Auth account lookup error:", authUserError);

          return jsonResponse(
            { error: "Could not retrieve the member's Auth account." },
            404,
          );
        }

        // Generate a new temporary password.
        const temporaryPassword = generateTemporaryPassword();

        // Update the existing Auth account.
        const { error: passwordResetError } =
          await admin.auth.admin.updateUserById(memberProfile.id, {
            password: temporaryPassword,
            app_metadata: {
              ...(authUserData.user.app_metadata ?? {}),
              must_change_password: true,
            },
          });

        if (passwordResetError) {
          console.error("Password reset error:", passwordResetError);

          return jsonResponse(
            { error: "Could not reset the member's password." },
            400,
          );
        }

        return jsonResponse({
          success: true,
          message: "Member password reset successfully.",
          account: {
            user_id: memberProfile.id,
            member_id: member.id,
            full_name: member.full_name,
            membership_id: member.membership_id,
            must_change_password: true,
          },
          temporary_password: temporaryPassword,
        });
      }

      // ADMIN: Create a new member login account.
      if (action !== "create") {
        return jsonResponse(
          { error: "Invalid or unsupported action." },
          400,
        );
      }

      const { member_id } = body;

      if (
        typeof member_id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(member_id)
      ) {
        return jsonResponse(
          { error: "A valid member ID is required." },
          400,
        );
      }

      // Find the existing member.
      const { data: member, error: memberError } = await admin
        .from("members")
        .select(
          "id, full_name, membership_id, email, phone_number, ippis_number, status",
        )
        .eq("id", member_id)
        .maybeSingle();

      if (memberError) {
        console.error("Member lookup error:", memberError);

        return jsonResponse(
          { error: "Could not retrieve member record." },
          500,
        );
      }

      if (!member) {
        return jsonResponse(
          { error: "Member record not found." },
          404,
        );
      }

      if (member.status !== "active") {
        return jsonResponse(
          { error: "Only active members can receive login accounts." },
          400,
        );
      }

      const email =
        typeof member.email === "string"
          ? member.email.trim().toLowerCase()
          : "";

      const phone =
        typeof member.phone_number === "string"
          ? member.phone_number.trim()
          : "";

      if (!email || !phone || !member.ippis_number) {
        return jsonResponse(
          {
            error:
              "Member must have an email address, phone number and IPPIS number before account creation.",
          },
          400,
        );
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse(
          { error: "Member email address is invalid." },
          400,
        );
      }

      if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
        return jsonResponse(
          {
            error:
              "Phone number must use international format, for example +2348012345678.",
          },
          400,
        );
      }

      // Check whether this member already has an account.
      const { data: existingProfile, error: existingProfileError } =
        await admin
          .from("profiles")
          .select("id")
          .eq("member_id", member.id)
          .maybeSingle();

      if (existingProfileError) {
        console.error(
          "Existing profile lookup error:",
          existingProfileError,
        );

        return jsonResponse(
          { error: "Could not verify existing member account." },
          500,
        );
      }

      if (existingProfile) {
        return jsonResponse(
          { error: "This member already has a login account." },
          409,
        );
      }

      // Generate a temporary password.
      const temporaryPassword = generateTemporaryPassword();

      // Create the Auth account.
      const { data: createdUser, error: createUserError } =
        await admin.auth.admin.createUser({
          email,
          password: temporaryPassword,
          email_confirm: true,
          app_metadata: {
            must_change_password: true,
          },
          user_metadata: {
            full_name: member.full_name,
            membership_id: member.membership_id,
          },
        });

      if (createUserError || !createdUser.user) {
        console.error("Auth user creation error:", createUserError);

        return jsonResponse(
          {
            error:
              "Could not create login account. Check whether this email is already registered.",
          },
          400,
        );
      }

      // Link the Auth account to the member.
      const { error: linkError } = await admin
        .from("profiles")
        .insert({
          id: createdUser.user.id,
          member_id: member.id,
          role: "member",
        });

      if (linkError) {
        console.error("Profile linking error:", linkError);

        // Roll back the Auth account if profile creation fails.
        const { error: rollbackError } =
          await admin.auth.admin.deleteUser(createdUser.user.id);

        if (rollbackError) {
          console.error("Auth rollback error:", rollbackError);
        }

        return jsonResponse(
          {
            error:
              "Could not link the login account to the member record. Please try again.",
          },
          500,
        );
      }

      return jsonResponse({
        success: true,
        message: "Member login account created successfully.",
        account: {
          user_id: createdUser.user.id,
          member_id: member.id,
          full_name: member.full_name,
          membership_id: member.membership_id,
          email,
          phone_number: phone,
          ippis_number: member.ippis_number,
          email_confirmed: true,
          must_change_password: true,
        },
        temporary_password: temporaryPassword,
      });
    } catch (error) {
      console.error("Manage member account error:", error);

      return jsonResponse(
        { error: "An unexpected server error occurred." },
        500,
      );
    }
  }),
};

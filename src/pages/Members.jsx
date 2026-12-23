import { useState, useEffect } from "react";
import { supabase } from "../../supabase";
import Modal from "../components/SharedModal.jsx";
import Pagination from "../components/Pagination.jsx";

function Members() {
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [statement, setStatement] = useState([]);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementError, setStatementError] = useState("");
  const [showStatement, setShowStatement] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Member actions and request forms
  const [showMemberActions, setShowMemberActions] = useState(false);
  const [requestType, setRequestType] = useState("");
  const [requestSaving, setRequestSaving] = useState(false);
  const [requestError, setRequestError] = useState("");

  const [requestData, setRequestData] = useState({
    requested_amount: "",
    reason: "",
    requested_commodity: "",
    requested_quantity: "",
  });

  // Manual savings transaction form
  const [savingsType, setSavingsType] = useState("");
  const [savingsSaving, setSavingsSaving] = useState(false);
  const [savingsError, setSavingsError] = useState("");

  const getLocalDate = () => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const [savingsData, setSavingsData] = useState({
    amount: "",
    transaction_date: getLocalDate(),
    description: "",
    reference: "",
  });

  // Independent pagination states
  const [membersPage, setMembersPage] = useState(1);
  const [statementPage, setStatementPage] = useState(1);

  const itemsPerPage = 10;

  const [statusUpdating, setStatusUpdating] = useState(false);

  // Login account management
  const [accountCreating, setAccountCreating] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [accountMessage, setAccountMessage] = useState("");

  const [formData, setFormData] = useState({
    full_name: "",
    ippis_number: "",
    email: "",
    phone_number: "",
    department: "",
    file_number: "",
  });

  // Accept Nigerian phone numbers in local or international format.
  const normalizeNigerianPhone = (value) => {
    const digits = value.replace(/\D/g, "");

    if (!digits) return null;

    let localNumber;

    if (digits.startsWith("234") && digits.length === 13) {
      localNumber = `0${digits.slice(3)}`;
    } else if (digits.startsWith("0") && digits.length === 11) {
      localNumber = digits;
    } else if (digits.length === 10) {
      localNumber = `0${digits}`;
    } else {
      return null;
    }

    return `+234${localNumber.slice(1)}`;
  };

  // Display Nigerian phone numbers in local format.
  const formatPhoneForDisplay = (value) => {
    if (!value) return "—";

    const digits = value.replace(/\D/g, "");

    if (digits.startsWith("234") && digits.length === 13) {
      return `0${digits.slice(3)}`;
    }

    if (digits.startsWith("0") && digits.length === 11) {
      return digits;
    }

    return value;
  };

  // Convert database duplicate errors into friendly messages.
  const getMemberSaveError = (error) => {
    if (error.code === "23505") {
      if (error.message?.includes("members_phone_canonical_unique_idx")) {
        return "This phone number is already registered to another member.";
      }

      if (error.message?.includes("members_ippis_number_key")) {
        return "This IPPIS number is already registered.";
      }

      if (error.message?.includes("members_email_unique_idx")) {
        return "This email address is already registered.";
      }

      return "A member with one of these details already exists.";
    }

    return error.message || "Unable to save member details.";
  };

  const fetchMembers = async () => {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("members")
      .select(
        "id, membership_id, full_name, ippis_number, email, phone_number, department, file_number, registration_date, status",
      )
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setMembers(data || []);
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMemberStatement = async (memberId) => {
    setStatementLoading(true);
    setStatementError("");
    setStatement([]);
    setShowStatement(true);
    setStartDate("");
    setEndDate("");
    setStatementPage(1);

    const { data, error } = await supabase
      .from("savings_transactions")
      .select(
        `
          id,
          transaction_type,
          amount,
          transaction_date,
          status,
          description,
          reference,
          payment_reference
        `,
      )
      .eq("member_id", memberId)
      .order("transaction_date", { ascending: false });

    if (error) {
      setStatementError(error.message);
    } else {
      setStatement(data || []);
    }

    setStatementLoading(false);
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleEditClick = () => {
    setFormData({
      full_name: selectedMember.full_name || "",
      ippis_number: selectedMember.ippis_number || "",
      email: selectedMember.email || "",
      phone_number:
        formatPhoneForDisplay(selectedMember.phone_number) === "—"
          ? ""
          : formatPhoneForDisplay(selectedMember.phone_number),
      department: selectedMember.department || "",
      file_number: selectedMember.file_number || "",
    });

    setIsEditing(true);
    setShowForm(false);
    setMessage("");
    setError("");
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const phoneNumber = normalizeNigerianPhone(formData.phone_number.trim());

    if (formData.phone_number.trim() && !phoneNumber) {
      setError(
        "Enter a valid Nigerian phone number, e.g. 08012345678 or +2348012345678.",
      );
      setSaving(false);
      return;
    }

    const updatedData = {
      full_name: formData.full_name.trim(),
      email: formData.email.trim() || null,
      phone_number: phoneNumber,
      department: formData.department.trim() || null,
      file_number: formData.file_number.trim() || null,
    };

    const { error } = await supabase
      .from("members")
      .update(updatedData)
      .eq("id", selectedMember.id);

    if (error) {
      setError(getMemberSaveError(error));
    } else {
      setMessage("Member details updated successfully!");
      setIsEditing(false);

      setSelectedMember({
        ...selectedMember,
        ...updatedData,
      });

      await fetchMembers();
    }

    setSaving(false);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    const phoneNumber = normalizeNigerianPhone(formData.phone_number.trim());

    if (formData.phone_number.trim() && !phoneNumber) {
      setError(
        "Enter a valid Nigerian phone number, e.g. 08012345678 or +2348012345678.",
      );
      setSaving(false);
      return;
    }

    const memberData = {
      full_name: formData.full_name.trim(),
      ippis_number: formData.ippis_number.trim(),
      email: formData.email.trim() || null,
      phone_number: phoneNumber,
      department: formData.department.trim() || null,
      file_number: formData.file_number.trim() || null,
    };

    if (!memberData.full_name || !memberData.ippis_number) {
      setError("Full name and IPPIS number are required.");
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("members").insert([memberData]);

    if (error) {
      setError(getMemberSaveError(error));
    } else {
      setMessage("Member registered successfully!");

      setFormData({
        full_name: "",
        ippis_number: "",
        email: "",
        phone_number: "",
        department: "",
        file_number: "",
      });

      setShowForm(false);
      setMembersPage(1);
      await fetchMembers();
    }

    setSaving(false);
  };

  // Open the member action popup
  const openMemberActions = (member) => {
    setSelectedMember(member);
    setShowMemberActions(true);
    setShowStatement(false);
    setStatement([]);
    setStatementError("");
    setMessage("");
    setError("");
    setAccountError("");
    setAccountMessage("");
    setTemporaryPassword("");
  };

  // Open member details
  const openMemberDetails = () => {
    setShowMemberActions(false);
    setSelectedMember(selectedMember);
    setShowStatement(false);
  };

  // Open a loan or commodity request form
  const openRequestForm = (type) => {
    setRequestType(type);
    setRequestError("");

    setRequestData({
      requested_amount: "",
      reason: "",
      requested_commodity: "",
      requested_quantity: "",
    });

    setShowMemberActions(false);
  };

  const handleRequestChange = (e) => {
    setRequestData({
      ...requestData,
      [e.target.name]: e.target.value,
    });
  };

  // Create a request for the selected member
  const handleCreateRequest = async (e) => {
    e.preventDefault();

    if (!selectedMember) {
      setRequestError("Please select a member first.");
      return;
    }

    setRequestSaving(true);
    setRequestError("");

    let result;

    if (requestType === "loan") {
      const amount = Number(requestData.requested_amount);

      if (!Number.isFinite(amount) || amount <= 0) {
        setRequestError("Enter a valid loan amount.");
        setRequestSaving(false);
        return;
      }

      if (!requestData.reason.trim()) {
        setRequestError("Please enter the reason for the loan.");
        setRequestSaving(false);
        return;
      }

      // Check whether the member already has an active loan request or loan
      const [pendingRequest, approvedRequest, existingLoans] =
        await Promise.all([
          supabase
            .from("loan_requests")
            .select("id")
            .eq("member_id", selectedMember.id)
            .eq("status", "pending")
            .limit(1),

          supabase
            .from("loan_requests")
            .select("id")
            .eq("member_id", selectedMember.id)
            .eq("status", "approved")
            .is("loan_id", null)
            .limit(1),

          supabase
            .from("loans")
            .select("approved_amount, loan_repayments(amount)")
            .eq("member_id", selectedMember.id),
        ]);

      if (
        pendingRequest.error ||
        approvedRequest.error ||
        existingLoans.error
      ) {
        setRequestError(
          pendingRequest.error?.message ||
            approvedRequest.error?.message ||
            existingLoans.error?.message,
        );
        setRequestSaving(false);
        return;
      }

      const hasOutstandingLoan = (existingLoans.data || []).some((loan) => {
        const totalRepaid = (loan.loan_repayments || []).reduce(
          (sum, repayment) => sum + Number(repayment.amount),
          0,
        );

        return Number(loan.approved_amount) - totalRepaid > 0;
      });

      if (
        pendingRequest.data?.length > 0 ||
        approvedRequest.data?.length > 0 ||
        hasOutstandingLoan
      ) {
        setRequestError(
          "This member already has a pending loan request or an unpaid approved loan. A new loan request can only be created after the existing loan is fully repaid.",
        );
        setRequestSaving(false);
        return;
      }

      result = await supabase.from("loan_requests").insert([
        {
          member_id: selectedMember.id,
          requested_amount: amount,
          reason: requestData.reason.trim(),
          status: "pending",
        },
      ]);
    } else if (requestType === "commodity") {
      const quantity = Number(requestData.requested_quantity);

      if (!requestData.requested_commodity.trim()) {
        setRequestError("Enter the name of the requested commodity.");
        setRequestSaving(false);
        return;
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        setRequestError("Enter a valid commodity quantity.");
        setRequestSaving(false);
        return;
      }

      // Check whether the member already has an active commodity request
      const { data: existingCommodityRequests, error: commodityCheckError } =
        await supabase
          .from("commodity_requests")
          .select(
            `
            id,
            status,
            total_cost,
            commodity_repayments (
              amount
            )
          `,
          )
          .eq("member_id", selectedMember.id);

      if (commodityCheckError) {
        setRequestError(commodityCheckError.message);
        setRequestSaving(false);
        return;
      }

      const hasActiveCommodityRequest = (existingCommodityRequests || []).some(
        (request) => {
          if (["pending", "approved"].includes(request.status)) {
            return true;
          }

          if (["issued", "repaying"].includes(request.status)) {
            const totalRepaid = (request.commodity_repayments || []).reduce(
              (sum, repayment) => sum + Number(repayment.amount || 0),
              0,
            );

            const outstanding = Number(request.total_cost || 0) - totalRepaid;

            return outstanding > 0;
          }

          return false;
        },
      );

      if (hasActiveCommodityRequest) {
        setRequestError(
          "This member already has a pending commodity request or an unpaid commodity balance. A new commodity request can only be created after the existing commodity has been fully paid.",
        );
        setRequestSaving(false);
        return;
      }

      result = await supabase.from("commodity_requests").insert([
        {
          member_id: selectedMember.id,
          requested_commodity: requestData.requested_commodity.trim(),
          requested_quantity: quantity,
          commodity_id: null,
          status: "pending",
        },
      ]);
    }

    if (result?.error) {
      setRequestError(result.error.message);
    } else {
      setMessage(
        requestType === "loan"
          ? `Loan request created for ${selectedMember.full_name}. It is pending review.`
          : `Commodity request created for ${selectedMember.full_name}. It is pending review.`,
      );

      setRequestType("");
      setRequestData({
        requested_amount: "",
        reason: "",
        requested_commodity: "",
        requested_quantity: "",
      });
    }

    setRequestSaving(false);
  };

  // Open manual savings contribution or withdrawal form
  const openSavingsForm = (type) => {
    setSavingsType(type);
    setSavingsError("");
    setShowMemberActions(false);
    setShowStatement(false);

    setSavingsData({
      amount: "",
      transaction_date: getLocalDate(),
      description: "",
      reference: "",
    });
  };

  const handleSavingsChange = (e) => {
    setSavingsData({
      ...savingsData,
      [e.target.name]: e.target.value,
    });
  };

  // Create a pending manual savings transaction for the selected member
  const handleCreateSavingsTransaction = async (e) => {
    e.preventDefault();

    if (!selectedMember) {
      setSavingsError("Please select a member first.");
      return;
    }

    const amount = Number(savingsData.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setSavingsError("Enter a valid amount greater than zero.");
      return;
    }

    if (!savingsData.transaction_date) {
      setSavingsError("Please select the transaction date.");
      return;
    }

    setSavingsSaving(true);
    setSavingsError("");

    const transaction = {
      member_id: selectedMember.id,
      transaction_type: savingsType,
      amount,
      transaction_date: savingsData.transaction_date,
      description:
        savingsData.description.trim() ||
        (savingsType === "contribution"
          ? "Manual savings contribution"
          : "Manual savings withdrawal"),
      reference: savingsData.reference.trim() || null,
      status: "pending",
    };

    const { error } = await supabase
      .from("savings_transactions")
      .insert([transaction]);

    if (error) {
      setSavingsError(error.message);
    } else {
      setMessage(
        savingsType === "contribution"
          ? `Manual savings contribution for ${selectedMember.full_name} was recorded and is pending approval.`
          : `Manual savings withdrawal for ${selectedMember.full_name} was recorded and is pending approval.`,
      );

      setSavingsType("");
      setSavingsData({
        amount: "",
        transaction_date: getLocalDate(),
        description: "",
        reference: "",
      });
    }

    setSavingsSaving(false);
  };

  // Create a new login account for a member.
  const handleCreateLoginAccount = async () => {
    if (!selectedMember) return;

    setAccountCreating(true);
    setAccountError("");
    setAccountMessage("");
    setTemporaryPassword("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "manage-member-account",
        {
          body: {
            action: "create",
            member_id: selectedMember.id,
          },
        },
      );

      if (error) {
        throw new Error(error.message);
      }

      if (!data?.success || !data?.temporary_password) {
        throw new Error(
          data?.error || data?.message || "Unable to create the login account.",
        );
      }

      setTemporaryPassword(data.temporary_password);
      setAccountMessage(
        `Login account created successfully for ${selectedMember.full_name}.`,
      );
    } catch (err) {
      setAccountError(err.message || "Failed to create login account.");
    } finally {
      setAccountCreating(false);
    }
  };

  // Reset the password of an existing member login account.
  const handleResetLoginPassword = async () => {
    if (!selectedMember) return;

    const confirmation = window.confirm(
      `Are you sure you want to reset the login password for ${selectedMember.full_name}? The member's current password will stop working.`,
    );

    if (!confirmation) return;

    setAccountCreating(true);
    setAccountError("");
    setAccountMessage("");
    setTemporaryPassword("");

    try {
      const { data, error } = await supabase.functions.invoke(
        "manage-member-account",
        {
          body: {
            action: "reset",
            member_id: selectedMember.id,
          },
        },
      );

      if (error) {
        throw new Error(error.message);
      }

      if (!data?.success || !data?.temporary_password) {
        throw new Error(
          data?.error || data?.message || "Unable to reset the login password.",
        );
      }

      setTemporaryPassword(data.temporary_password);
      setAccountMessage(
        `Login password reset successfully for ${selectedMember.full_name}.`,
      );
    } catch (err) {
      setAccountError(err.message || "Failed to reset login password.");
    } finally {
      setAccountCreating(false);
    }
  };

  // Copy the temporary password.
  const handleCopyTemporaryPassword = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);

      setAccountMessage(
        "Temporary password copied. Share it securely with the member.",
      );
    } catch {
      setAccountError(
        "Could not copy the password automatically. Please select and copy it manually.",
      );
    }
  };

  // Activate or deactivate a member without deleting their records
  const toggleMemberStatus = async () => {
    if (!selectedMember) return;

    const currentStatus = (selectedMember.status || "active").toLowerCase();

    const newStatus = currentStatus === "active" ? "inactive" : "active";

    const confirmation = window.confirm(
      `Are you sure you want to ${newStatus === "inactive" ? "deactivate" : "activate"} ${selectedMember.full_name}?`,
    );

    if (!confirmation) return;

    setStatusUpdating(true);
    setError("");
    setMessage("");

    const { error } = await supabase
      .from("members")
      .update({ status: newStatus })
      .eq("id", selectedMember.id);

    if (error) {
      setError(error.message);
    } else {
      setSelectedMember({
        ...selectedMember,
        status: newStatus,
      });

      setMessage(
        `${selectedMember.full_name} has been ${newStatus === "active" ? "activated" : "deactivated"} successfully.`,
      );

      await fetchMembers();
    }

    setStatusUpdating(false);
  };

  // Savings statement calculations
  const filteredStatement = statement.filter((item) => {
    const transactionDate = item.transaction_date;

    const afterStartDate = !startDate || transactionDate >= startDate;
    const beforeEndDate = !endDate || transactionDate <= endDate;

    return afterStartDate && beforeEndDate;
  });

  const periodContributions = filteredStatement
    .filter(
      (item) =>
        item.transaction_type === "contribution" && item.status === "completed",
    )
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const periodWithdrawals = filteredStatement
    .filter(
      (item) =>
        item.transaction_type === "withdrawal" && item.status === "completed",
    )
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalContributions = statement
    .filter(
      (item) =>
        item.transaction_type === "contribution" && item.status === "completed",
    )
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalWithdrawals = statement
    .filter(
      (item) =>
        item.transaction_type === "withdrawal" && item.status === "completed",
    )
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const reservedWithdrawals = statement
    .filter(
      (item) =>
        item.transaction_type === "withdrawal" && item.status === "approved",
    )
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const actualBalance = totalContributions - totalWithdrawals;
  const availableBalance = actualBalance - reservedWithdrawals;

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 2,
    }).format(amount);

  // Filter members before pagination
  const filteredMembers = members.filter((member) =>
    `${member.full_name} ${member.ippis_number} ${member.membership_id}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const paginatedMembers = filteredMembers.slice(
    (membersPage - 1) * itemsPerPage,
    membersPage * itemsPerPage,
  );

  const paginatedStatement = filteredStatement.slice(
    (statementPage - 1) * itemsPerPage,
    statementPage * itemsPerPage,
  );

  const displayStatus = (status) => {
    return status ? status.charAt(0).toUpperCase() + status.slice(1) : "Active";
  };

  return (
    <div className="members-page">
      <h1>Members Management</h1>
      <p>Manage registered CoopLedger cooperative members.</p>

      <div className="members-toolbar">
        <input
          type="text"
          placeholder="Search members..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setMembersPage(1);
          }}
        />

        <button
          onClick={() => {
            setMessage("");
            setError("");
            setIsEditing(false);
            setSelectedMember(null);

            setFormData({
              full_name: "",
              ippis_number: "",
              email: "",
              phone_number: "",
              department: "",
              file_number: "",
            });

            setShowForm(true);
          }}
        >
          Register New Member
        </button>
      </div>

      {message && <p className="success-message">{message}</p>}
      {error && <p className="error-message">{error}</p>}

      {/* Register or edit member form */}
      {showForm && (
        <div className="member-form">
          <h2>{isEditing ? "Edit Member Details" : "Register New Member"}</h2>

          <form onSubmit={isEditing ? handleUpdate : handleRegister}>
            <input
              name="full_name"
              placeholder="Full Name"
              value={formData.full_name}
              onChange={handleChange}
              required
            />

            <input
              name="ippis_number"
              placeholder="IPPIS Number"
              value={formData.ippis_number}
              onChange={handleChange}
              required
              disabled={isEditing}
            />

            <input
              name="email"
              type="email"
              placeholder="Email Address"
              value={formData.email}
              onChange={handleChange}
            />

            <input
              name="phone_number"
              type="tel"
              placeholder="Phone Number"
              value={formData.phone_number}
              onChange={handleChange}
            />

            <input
              name="department"
              placeholder="Department / Organisation"
              value={formData.department}
              onChange={handleChange}
            />

            <input
              name="file_number"
              placeholder="File Number"
              value={formData.file_number}
              onChange={handleChange}
            />

            <div className="form-actions">
              <button type="submit" disabled={saving}>
                {saving
                  ? isEditing
                    ? "Updating..."
                    : "Registering..."
                  : isEditing
                    ? "Update Member"
                    : "Register Member"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setIsEditing(false);
                  setShowMemberActions(true);
                }}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Member action popup */}
      <Modal
        isOpen={showMemberActions}
        onClose={() => {
          setShowMemberActions(false);
          setSelectedMember(null);
          setAccountError("");
          setAccountMessage("");
          setTemporaryPassword("");
        }}
        title="Member Actions"
      >
        {selectedMember && (
          <div className="loan-approval-form">
            <div className="form-group">
              <label>Member</label>
              <p>{selectedMember.full_name}</p>
            </div>

            <div className="form-group">
              <label>Membership Number</label>
              <p>{selectedMember.membership_id || "—"}</p>
            </div>

            <div className="monthly-repayment-preview">
              <p>Select an action to continue.</p>
            </div>

            <div className="modal-actions-buttons">
              <button type="button" onClick={openMemberDetails}>
                Member Details
              </button>

              <button
                type="button"
                onClick={handleCreateLoginAccount}
                disabled={
                  accountCreating ||
                  (selectedMember.status || "active").toLowerCase() !== "active"
                }
              >
                {accountCreating
                  ? "Creating Account..."
                  : "Create Login Account"}
              </button>

              <button
                type="button"
                onClick={handleResetLoginPassword}
                disabled={
                  accountCreating ||
                  (selectedMember.status || "active").toLowerCase() !== "active"
                }
              >
                {accountCreating ? "Processing..." : "Reset Login Password"}
              </button>

              <button type="button" onClick={() => openRequestForm("loan")}>
                Loan Request
              </button>

              <button
                type="button"
                onClick={() => openRequestForm("commodity")}
              >
                Commodity Request
              </button>

              <button
                type="button"
                onClick={() => openSavingsForm("contribution")}
              >
                Manual Savings Contribution
              </button>

              <button
                type="button"
                onClick={() => openSavingsForm("withdrawal")}
              >
                Manual Savings Withdrawal
              </button>
            </div>

            {accountError && <p className="error-message">{accountError}</p>}

            {accountMessage && (
              <div className="success-message">
                <p>{accountMessage}</p>

                {temporaryPassword && (
                  <>
                    <div className="form-group">
                      <label>Temporary Password</label>
                      <input type="text" value={temporaryPassword} readOnly />
                    </div>

                    <button type="button" onClick={handleCopyTemporaryPassword}>
                      Copy Temporary Password
                    </button>

                    <p>
                      The member must use this temporary password for their next
                      login and change it before accessing the portal.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        isOpen={isEditing}
        onClose={() => {
          if (!saving) {
            setIsEditing(false);
            setError("");
          }
        }}
        title="Edit Member Details"
      >
        <form onSubmit={handleUpdate}>
          <div className="loan-approval-form">
            <div className="form-group">
              <label>Full Name</label>
              <input
                name="full_name"
                value={formData.full_name}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label>IPPIS Number</label>
              <input
                name="ippis_number"
                value={formData.ippis_number}
                disabled
              />
            </div>

            <div className="form-group">
              <label>Email Address</label>
              <input
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <input
                name="phone_number"
                type="tel"
                value={formData.phone_number}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label>Department / Organisation</label>
              <input
                name="department"
                value={formData.department}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label>File Number</label>
              <input
                name="file_number"
                value={formData.file_number}
                onChange={handleChange}
              />
            </div>

            {error && <p className="error-message">{error}</p>}

            <div className="modal-actions">
              <button type="submit" disabled={saving}>
                {saving ? "Updating..." : "Update Member"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setError("");
                }}
                disabled={saving}
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Loan and commodity request forms */}
      <Modal
        isOpen={Boolean(requestType)}
        onClose={() => {
          if (!requestSaving) {
            setRequestType("");
            setRequestError("");
            setSelectedMember(null);
          }
        }}
        title={
          requestType === "loan"
            ? "Create Loan Request"
            : "Create Commodity Request"
        }
      >
        {selectedMember && requestType && (
          <form onSubmit={handleCreateRequest}>
            <div className="loan-approval-form">
              <p>
                Member: <strong>{selectedMember.full_name}</strong>
              </p>

              <p>
                Membership Number:{" "}
                <strong>{selectedMember.membership_id || "—"}</strong>
              </p>

              {requestType === "loan" && (
                <>
                  <div className="form-group">
                    <label>Requested Loan Amount (₦)</label>
                    <input
                      type="number"
                      name="requested_amount"
                      min="0.01"
                      step="0.01"
                      value={requestData.requested_amount}
                      onChange={handleRequestChange}
                      placeholder="Enter requested amount"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Reason for Loan</label>
                    <textarea
                      name="reason"
                      value={requestData.reason}
                      onChange={handleRequestChange}
                      placeholder="Enter reason for the loan"
                      rows="4"
                      required
                    />
                  </div>
                </>
              )}

              {requestType === "commodity" && (
                <>
                  <div className="form-group">
                    <label>Requested Commodity</label>
                    <input
                      type="text"
                      name="requested_commodity"
                      value={requestData.requested_commodity}
                      onChange={handleRequestChange}
                      placeholder="Enter commodity name"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Requested Quantity</label>
                    <input
                      type="number"
                      name="requested_quantity"
                      min="0.01"
                      step="0.01"
                      value={requestData.requested_quantity}
                      onChange={handleRequestChange}
                      placeholder="Enter quantity"
                      required
                    />
                  </div>
                </>
              )}

              {requestError && <p className="error-message">{requestError}</p>}

              <p>
                <strong>Status:</strong> Pending review
              </p>

              <div className="modal-actions">
                <button type="submit" disabled={requestSaving}>
                  {requestSaving ? "Submitting..." : "Submit Request"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRequestType("");
                    setRequestError("");
                    setSelectedMember(null);
                  }}
                  disabled={requestSaving}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Manual savings contribution and withdrawal form */}
      <Modal
        isOpen={Boolean(savingsType)}
        onClose={() => {
          if (!savingsSaving) {
            setSavingsType("");
            setSavingsError("");
            setSelectedMember(null);
          }
        }}
        title={
          savingsType === "contribution"
            ? "Manual Savings Contribution"
            : "Manual Savings Withdrawal"
        }
      >
        {selectedMember && savingsType && (
          <form onSubmit={handleCreateSavingsTransaction}>
            <div className="loan-approval-form">
              <div className="form-group">
                <label>Member</label>
                <p>{selectedMember.full_name}</p>
              </div>

              <div className="form-group">
                <label>Membership Number</label>
                <p>{selectedMember.membership_id || "—"}</p>
              </div>

              <div className="form-group">
                <label>IPPIS Number</label>
                <p>{selectedMember.ippis_number || "—"}</p>
              </div>

              <div className="form-group">
                <label>Amount (₦)</label>
                <input
                  type="number"
                  name="amount"
                  min="0.01"
                  step="0.01"
                  value={savingsData.amount}
                  onChange={handleSavingsChange}
                  placeholder="Enter amount"
                  required
                />
              </div>

              <div className="form-group">
                <label>Transaction Date</label>
                <input
                  type="date"
                  name="transaction_date"
                  value={savingsData.transaction_date}
                  onChange={handleSavingsChange}
                  required
                />
              </div>

              <div className="form-group">
                <label>Description</label>
                <textarea
                  name="description"
                  value={savingsData.description}
                  onChange={handleSavingsChange}
                  placeholder={
                    savingsType === "contribution"
                      ? "e.g. Direct payment made by member"
                      : "e.g. Manual withdrawal request"
                  }
                  rows="3"
                />
              </div>

              <div className="form-group">
                <label>Reference (Optional)</label>
                <input
                  type="text"
                  name="reference"
                  value={savingsData.reference}
                  onChange={handleSavingsChange}
                  placeholder="Enter receipt or transaction reference"
                />
              </div>

              {savingsError && <p className="error-message">{savingsError}</p>}

              <p>
                <strong>Status:</strong> Pending approval
              </p>

              <div className="modal-actions">
                <button type="submit" disabled={savingsSaving}>
                  {savingsSaving ? "Recording..." : "Record Transaction"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSavingsType("");
                    setSavingsError("");
                    setSelectedMember(null);
                  }}
                  disabled={savingsSaving}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Selected member details */}
      {selectedMember && !showMemberActions && !requestType && !savingsType && (
        <div className="member-details">
          <div className="member-details-header">
            <h2>Member Details</h2>

            <button
              onClick={() => {
                setSelectedMember(null);
                setShowStatement(false);
                setStatement([]);
                setStatementError("");
                setShowForm(false);
                setIsEditing(false);
              }}
            >
              Close
            </button>
          </div>

          <p>
            <strong>Full Name:</strong> {selectedMember.full_name}
          </p>

          <p>
            <strong>IPPIS Number:</strong> {selectedMember.ippis_number}
          </p>

          <p>
            <strong>Membership Number:</strong>{" "}
            {selectedMember.membership_id || "—"}
          </p>

          <p>
            <strong>Email:</strong> {selectedMember.email || "—"}
          </p>

          <p>
            <strong>Phone:</strong>{" "}
            {formatPhoneForDisplay(selectedMember.phone_number)}
          </p>

          <p>
            <strong>Department:</strong> {selectedMember.department || "—"}
          </p>

          <p>
            <strong>File Number:</strong> {selectedMember.file_number || "—"}
          </p>

          <p>
            <strong>Registration Date:</strong>{" "}
            {selectedMember.registration_date || "—"}
          </p>

          <p>
            <strong>Status:</strong> {displayStatus(selectedMember.status)}
          </p>

          <div className="form-actions">
            <button type="button" onClick={handleEditClick}>
              Edit Member
            </button>

            <button
              type="button"
              onClick={toggleMemberStatus}
              disabled={statusUpdating}
            >
              {statusUpdating
                ? "Updating..."
                : (selectedMember.status || "active").toLowerCase() === "active"
                  ? "Deactivate Member"
                  : "Activate Member"}
            </button>

            <button
              type="button"
              onClick={() => fetchMemberStatement(selectedMember.id)}
            >
              View Savings Statement
            </button>
          </div>

          {showStatement && (
            <div className="member-savings-statement">
              <h3>Savings Statement</h3>

              <div className="statement-date-filters">
                <div>
                  <label>Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setStatementPage(1);
                    }}
                  />
                </div>

                <div>
                  <label>End Date</label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setStatementPage(1);
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                    setStatementPage(1);
                  }}
                >
                  Clear Dates
                </button>
              </div>

              <button type="button" onClick={() => window.print()}>
                Print Statement
              </button>

              {statementLoading && <p>Loading statement...</p>}

              {statementError && (
                <p className="error-message">{statementError}</p>
              )}

              {!statementLoading && !statementError && (
                <>
                  <h3>Selected Period Summary</h3>

                  <div className="stats-grid">
                    <div className="stat-card">
                      <h3>Period Contributions</h3>
                      <h2>{formatCurrency(periodContributions)}</h2>
                    </div>

                    <div className="stat-card">
                      <h3>Period Withdrawals</h3>
                      <h2>{formatCurrency(periodWithdrawals)}</h2>
                    </div>
                  </div>

                  <h3>Overall Savings Summary</h3>

                  <div className="stats-grid">
                    <div className="stat-card">
                      <h3>Total Contributions</h3>
                      <h2>{formatCurrency(totalContributions)}</h2>
                    </div>

                    <div className="stat-card">
                      <h3>Total Withdrawals</h3>
                      <h2>{formatCurrency(totalWithdrawals)}</h2>
                    </div>

                    <div className="stat-card">
                      <h3>Actual Balance</h3>
                      <h2>{formatCurrency(actualBalance)}</h2>
                    </div>

                    <div className="stat-card">
                      <h3>Available Balance</h3>
                      <h2>{formatCurrency(availableBalance)}</h2>
                    </div>
                  </div>

                  <h3>Transaction History</h3>
                  <div table-container>
                    <table className="members-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Type</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Reference</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredStatement.length === 0 ? (
                          <tr>
                            <td colSpan="5">No savings transactions found.</td>
                          </tr>
                        ) : (
                          paginatedStatement.map((item) => (
                            <tr key={item.id}>
                              <td>{item.transaction_date}</td>
                              <td>{item.transaction_type}</td>
                              <td>{formatCurrency(Number(item.amount))}</td>
                              <td>{item.status}</td>
                              <td>{item.reference || "—"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <Pagination
                    currentPage={statementPage}
                    totalItems={filteredStatement.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setStatementPage}
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Members table */}
      {!selectedMember && (
        <div className="members-table">
          <table>
            <thead>
              <tr>
                <th>Member Name</th>
                <th>IPPIS Number</th>
                <th>Membership Number</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4">Loading members...</td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan="4">No members found.</td>
                </tr>
              ) : (
                paginatedMembers.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <button
                        type="button"
                        className="member-name-button"
                        onClick={() => openMemberActions(member)}
                      >
                        {member.full_name}
                      </button>
                    </td>

                    <td>{member.ippis_number}</td>

                    <td>{member.membership_id || "—"}</td>

                    <td>{displayStatus(member.status)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <Pagination
            currentPage={membersPage}
            totalItems={filteredMembers.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setMembersPage}
          />
        </div>
      )}
    </div>
  );
}

export default Members;

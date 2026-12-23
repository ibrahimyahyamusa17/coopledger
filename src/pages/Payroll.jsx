import "./Payroll.css";
import * as XLSX from "xlsx";
import { useState, useEffect } from "react";
import { supabase } from "../../supabase";
import Modal from "../components/SharedModal.jsx";
import Pagination from "../components/Pagination.jsx";

function Payroll() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [importType, setImportType] = useState("savings");
  const [payrollPeriod, setPayrollPeriod] = useState("");
  const [members, setMembers] = useState([]);
  const [matchedRecords, setMatchedRecords] = useState([]);
  const [unmatchedRecords, setUnmatchedRecords] = useState([]);
  const [registeringRecord, setRegisteringRecord] = useState(null);

  const [newMemberData, setNewMemberData] = useState({
    full_name: "",
    ippis_number: "",
    file_number: "",
    department: "",
    phone_number: "",
    email: "",
  });

  const [duplicateRecords, setDuplicateRecords] = useState([]);
  const [payrollData, setPayrollData] = useState([]);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState("");

  const [approvalImportId, setApprovalImportId] = useState(null);

  const [noticeModal, setNoticeModal] = useState({
    isOpen: false,
    title: "",
    message: "",
  });

  const [payrollStats, setPayrollStats] = useState({
    totalImports: 0,
    totalRecords: 0,
    matchedRecords: 0,
    unmatchedRecords: 0,
    duplicateRecords: 0,
    totalAmount: 0,
    unallocatedAmount: 0,
  });

  const [savedImports, setSavedImports] = useState([]);
  const [unmatchedSavedRecords, setUnmatchedSavedRecords] = useState([]);
  const [loadingUnmatched, setLoadingUnmatched] = useState(false);
  const [loadingImports, setLoadingImports] = useState(true);
  const [savingMember, setSavingMember] = useState(false);
  const [savingImport, setSavingImport] = useState(false);

  // PAGINATION
  const [tablePages, setTablePages] = useState({});
  const itemsPerPage = 10;

  const getPageDetails = (tableKey, rows) => {
    const totalPages = Math.max(1, Math.ceil(rows.length / itemsPerPage));

    const currentPage = Math.min(tablePages[tableKey] || 1, totalPages);

    const startIndex = (currentPage - 1) * itemsPerPage;

    return {
      currentPage,
      pageRows: rows.slice(startIndex, startIndex + itemsPerPage),
    };
  };

  const changeTablePage = (tableKey, page) => {
    setTablePages((previous) => ({
      ...previous,
      [tableKey]: page,
    }));
  };

  const renderPagination = (tableKey, rows) => {
    const { currentPage } = getPageDetails(tableKey, rows);

    return (
      <Pagination
        currentPage={currentPage}
        totalItems={rows.length}
        itemsPerPage={itemsPerPage}
        onPageChange={(page) => changeTablePage(tableKey, page)}
      />
    );
  };

  const normalizeIPPIS = (value) =>
    String(value ?? "")
      .trim()
      .replace(/\s/g, "");

  const getRecordIPPIS = (record) =>
    String(
      record["IPPIS Number"] ||
        record["IPPIS No"] ||
        record["IPPIS"] ||
        record.ippis_number ||
        "",
    ).trim();

  const getRecordName = (record) =>
    String(
      record["Names"] ||
        record["Employee Name"] ||
        record["Name"] ||
        record.full_name ||
        "",
    ).trim();

  const getPayrollAmount = (record) => {
    const value = record.amount ?? record["Amount"] ?? 0;

    const amount = Number(
      String(value)
        .replace(/,/g, "")
        .replace(/[^\d.-]/g, ""),
    );

    return Number.isFinite(amount) ? amount : 0;
  };

  const fetchPayrollStats = async () => {
    const { data: imports, error: importsError } = await supabase
      .from("payroll_imports")
      .select(
        "id, payroll_period, import_type, unmatched_rows, status, total_rows, matched_rows, duplicate_rows, total_amount",
      )
      .order("uploaded_at", { ascending: false });

    if (importsError) {
      setError("Unable to load payroll summary.");
      return;
    }

    setSavedImports(imports || []);

    const { data: records, error: recordsError } = await supabase
      .from("payroll_import_records")
      .select("unallocated_amount");

    if (recordsError) {
      setError("Unable to load payroll records summary.");
      return;
    }

    setPayrollStats({
      totalImports: imports.length,
      totalRecords: imports.reduce(
        (sum, item) => sum + Number(item.total_rows || 0),
        0,
      ),
      matchedRecords: imports.reduce(
        (sum, item) => sum + Number(item.matched_rows || 0),
        0,
      ),
      unmatchedRecords: imports.reduce(
        (sum, item) => sum + Number(item.unmatched_rows || 0),
        0,
      ),
      duplicateRecords: imports.reduce(
        (sum, item) => sum + Number(item.duplicate_rows || 0),
        0,
      ),
      totalAmount: imports.reduce(
        (sum, item) => sum + Number(item.total_amount || 0),
        0,
      ),
      unallocatedAmount: records.reduce(
        (sum, item) => sum + Number(item.unallocated_amount || 0),
        0,
      ),
    });
  };

  useEffect(() => {
    const fetchMembers = async () => {
      const { data, error: fetchError } = await supabase
        .from("members")
        .select("id, full_name, ippis_number, file_number, department");

      if (fetchError) {
        setError("Unable to load registered members.");
        return;
      }

      setMembers(data || []);
    };

    fetchMembers();
  }, []);

  useEffect(() => {
    fetchPayrollStats().finally(() => {
      setLoadingImports(false);
    });
  }, []);

  const handleFileChange = (event) => {
    const file = event.target.files[0];

    if (!file) return;

    setSelectedFile(file);
    setPayrollData([]);
    setMatchedRecords([]);
    setUnmatchedRecords([]);
    setDuplicateRecords([]);
    setShowConfirmation(false);
    setError("");

    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const workbook = XLSX.read(e.target.result, {
          type: "array",
        });

        const firstSheetName = workbook.SheetNames[0];

        if (!firstSheetName) {
          throw new Error("No worksheet found.");
        }

        const worksheet = workbook.Sheets[firstSheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, {
          defval: "",
        });

        if (rows.length === 0) {
          throw new Error("The selected file contains no records.");
        }

        setPayrollData(rows);
        setTablePages((previous) => ({
          ...previous,
          "payroll-preview": 1,
        }));
      } catch (err) {
        setError(err.message || "Unable to read the payroll file.");
        setSelectedFile(null);
      }
    };

    reader.onerror = () => {
      setError("There was a problem reading the selected file.");
      setSelectedFile(null);
    };

    reader.readAsArrayBuffer(file);
  };

  const handleMatchRecords = () => {
    setError("");
    setMatchedRecords([]);
    setUnmatchedRecords([]);
    setDuplicateRecords([]);

    if (!payrollPeriod) {
      setError("Please select the payroll period.");
      return;
    }

    if (!importType) {
      setError("Please select the import type.");
      return;
    }

    if (payrollData.length === 0) {
      setError("Please select a payroll file first.");
      return;
    }

    if (members.length === 0) {
      setError("No registered members are available for matching.");
      return;
    }

    const normalizeHeader = (header) =>
      String(header)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");

    const ippisColumn = Object.keys(payrollData[0]).find((key) =>
      ["ippisnumber", "ippisno", "ippis"].includes(normalizeHeader(key)),
    );

    if (!ippisColumn) {
      setError("The payroll file does not contain an IPPIS column.");
      return;
    }

    const ippisCounts = {};

    payrollData.forEach((record) => {
      const ippis = normalizeIPPIS(record[ippisColumn]);

      if (ippis) {
        ippisCounts[ippis] = (ippisCounts[ippis] || 0) + 1;
      }
    });

    const matched = [];
    const unmatched = [];
    const duplicates = [];

    payrollData.forEach((record) => {
      const ippis = normalizeIPPIS(record[ippisColumn]);

      if (ippis && ippisCounts[ippis] > 1) {
        duplicates.push(record);
        return;
      }

      const member = members.find(
        (item) => normalizeIPPIS(item.ippis_number) === ippis,
      );

      if (member && ippis) {
        matched.push({ ...record, matched_member: member });
      } else {
        unmatched.push(record);
      }
    });

    setMatchedRecords(matched);
    setUnmatchedRecords(unmatched);
    setDuplicateRecords(duplicates);

    setTablePages((previous) => ({
      ...previous,
      "unmatched-payroll": 1,
    }));

    setShowConfirmation(true);
  };

  const handleRegisterUnmatched = (record) => {
    setRegisteringRecord(record);

    setNewMemberData({
      full_name: getRecordName(record),
      ippis_number: getRecordIPPIS(record),
      file_number: record["File Number"] || record.file_number || "",
      department: record["Department"] || record.department || "",
      phone_number: "",
      email: "",
    });

    setError("");
  };

  const handleSaveNewMember = async () => {
    const fullName = newMemberData.full_name.trim();
    const ippisNumber = normalizeIPPIS(newMemberData.ippis_number);

    if (!fullName || !ippisNumber) {
      setError("Full Name and IPPIS Number are required.");
      return;
    }

    setSavingMember(true);
    setError("");

    try {
      const { data: existingMember, error: checkError } = await supabase
        .from("members")
        .select("id")
        .eq("ippis_number", ippisNumber)
        .maybeSingle();

      if (checkError) {
        throw new Error("Unable to verify the IPPIS Number.");
      }

      if (existingMember) {
        throw new Error("This IPPIS Number is already registered.");
      }

      const { data: newMember, error: insertError } = await supabase
        .from("members")
        .insert({
          ...newMemberData,
          full_name: fullName,
          ippis_number: ippisNumber,
        })
        .select("id, full_name, ippis_number, file_number, department")
        .single();

      if (insertError) {
        throw new Error(insertError.message);
      }

      setMembers((previous) => [...previous, newMember]);

      setMatchedRecords((previous) => [
        ...previous,
        { ...registeringRecord, matched_member: newMember },
      ]);

      setUnmatchedRecords((previous) =>
        previous.filter(
          (record) => normalizeIPPIS(getRecordIPPIS(record)) !== ippisNumber,
        ),
      );

      setRegisteringRecord(null);
      setError("");
    } catch (err) {
      setError(err.message || "Unable to register member.");
    } finally {
      setSavingMember(false);
    }
  };

  const handleSavePayrollImport = async () => {
    if (!selectedFile) {
      setError("Please select a payroll file.");
      return;
    }

    setSavingImport(true);
    setError("");

    try {
      const recordsToSave = [
        ...matchedRecords.map((record) => ({
          ippis_number: getRecordIPPIS(record),
          full_name: getRecordName(record),
          file_number: record["File Number"] || record.file_number || "",
          department: record["Department"] || record.department || "",
          amount: getPayrollAmount(record),
          member_id: record.matched_member.id,
          processing_status: "matched",
        })),

        ...unmatchedRecords.map((record) => ({
          ippis_number: getRecordIPPIS(record),
          full_name:
            record["Employee Name"] || record["Name"] || record.full_name || "",
          file_number: record["File Number"] || record.file_number || "",
          department: record["Department"] || record.department || "",
          amount: getPayrollAmount(record),
          member_id: null,
          processing_status: "unmatched",
        })),
      ];

      const { error: saveError } = await supabase.rpc("save_payroll_import", {
        p_payroll_period: payrollPeriod,
        p_import_type: importType,
        p_file_name: selectedFile.name,
        p_total_rows: payrollData.length,
        p_matched_rows: matchedRecords.length,
        p_unmatched_rows: unmatchedRecords.length,
        p_duplicate_rows: duplicateRecords.length,
        p_total_amount: totalPayrollAmount,
        p_records: recordsToSave,
      });

      if (saveError) {
        throw new Error(saveError.message);
      }

      setNoticeModal({
        isOpen: true,
        title: "Import Saved Successfully",
        message: "The payroll import has been saved successfully.",
      });

      setShowConfirmation(false);
      setSelectedFile(null);
      setPayrollData([]);
      setMatchedRecords([]);
      setUnmatchedRecords([]);
      setDuplicateRecords([]);
      setPayrollPeriod("");

      setTablePages((previous) => ({
        ...previous,
        "payroll-preview": 1,
        "unmatched-payroll": 1,
      }));

      await fetchPayrollStats();
    } catch (err) {
      if (err.message?.includes("payroll_imports_period_type_unique")) {
        const typeName =
          importType.charAt(0).toUpperCase() + importType.slice(1);

        setError(
          `A ${typeName} payroll has already been uploaded for ${payrollPeriod}. Only one ${typeName} payroll import is allowed per month.`,
        );
      } else {
        setError(
          err.message || "Unable to save payroll import. Please try again.",
        );
      }
    } finally {
      setSavingImport(false);
    }
  };

  const handleApprovePayrollImport = (importId) => {
    setApprovalImportId(importId);
  };

  const handleConfirmPayrollApproval = async () => {
    if (!approvalImportId) return;

    setError("");

    const { error: approvalError } = await supabase.rpc(
      "approve_payroll_import",
      {
        p_import_id: approvalImportId,
      },
    );

    if (approvalError) {
      setError(approvalError.message);
      return;
    }

    setApprovalImportId(null);

    setNoticeModal({
      isOpen: true,
      title: "Payroll Approved",
      message:
        "Payroll has been approved and deductions processed successfully.",
    });

    await fetchPayrollStats();
  };

  const handleDownloadUnmatchedRecords = async () => {
    setLoadingUnmatched(true);
    setError("");

    try {
      const { data, error: fetchError } = await supabase
        .from("payroll_import_records")
        .select(
          `
          ippis_number,
          full_name,
          file_number,
          department,
          amount,
          issue_description,
          payroll_imports!inner (
            payroll_period,
            import_type
          )
        `,
        )
        .eq("processing_status", "unmatched");

      if (fetchError) {
        throw new Error(fetchError.message);
      }

      setUnmatchedSavedRecords(data || []);

      if (!data || data.length === 0) {
        setNoticeModal({
          isOpen: true,
          title: "No Unmatched Records",
          message:
            "There are currently no unmatched payroll records to download.",
        });
        return;
      }

      const excelData = data.map((record) => ({
        "Payroll Month": record.payroll_imports.payroll_period,
        "Import Type": record.payroll_imports.import_type,
        "Employee Name": record.full_name,
        "IPPIS Number": record.ippis_number,
        "File Number": record.file_number,
        Department: record.department,
        "Deduction Amount": Number(record.amount),
        "Issue Description": record.issue_description || "",
      }));

      const worksheet = XLSX.utils.json_to_sheet(excelData);
      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(workbook, worksheet, "Unmatched Records");

      XLSX.writeFile(workbook, "CoopLedger-Unmatched-Records.xlsx");
    } catch (err) {
      setError(err.message || "Unable to download unmatched records.");
    } finally {
      setLoadingUnmatched(false);
    }
  };

  const totalPayrollAmount = payrollData.reduce(
    (total, record) => total + getPayrollAmount(record),
    0,
  );

  return (
    <div className="dashboard-page payroll-page">
      {/* PAGE HEADER */}
      <div className="page-header payroll-header">
        <div>
          <h1>Payroll Management</h1>
          <p>Upload monthly payroll records and manage member deductions.</p>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* PAYROLL SUMMARY */}
      <div className="stats-grid">
        <div className="stat-card">
          <h3>Total Payroll Imports</h3>
          <h2>{payrollStats.totalImports}</h2>
        </div>

        <div className="stat-card">
          <h3>Total Records</h3>
          <h2>{payrollStats.totalRecords}</h2>
        </div>

        <div className="stat-card">
          <h3>Matched Records</h3>
          <h2>{payrollStats.matchedRecords}</h2>
        </div>

        <div className="stat-card">
          <h3>Unmatched Records</h3>
          <h2>{payrollStats.unmatchedRecords}</h2>
        </div>

        <div className="stat-card">
          <h3>Duplicate Records</h3>
          <h2>{payrollStats.duplicateRecords}</h2>
        </div>

        <div className="stat-card">
          <h3>Total Payroll Amount</h3>
          <h2>₦{payrollStats.totalAmount.toLocaleString("en-NG")}</h2>
        </div>

        <div className="stat-card">
          <h3>Unallocated Amount</h3>
          <h2>₦{payrollStats.unallocatedAmount.toLocaleString("en-NG")}</h2>
        </div>
      </div>

      {/* SAVED PAYROLL IMPORTS */}
      <section className="dashboard-section payroll-imports-section">
        <div className="section-header payroll-imports-header">
          <div>
            <h2>Saved Payroll Imports</h2>
            <p>Review uploaded payroll files and approve pending imports.</p>
          </div>

          <div className="section-actions">
            <button
              type="button"
              onClick={handleDownloadUnmatchedRecords}
              disabled={loadingUnmatched}
              className="btn-secondary"
            >
              {loadingUnmatched
                ? "Preparing Download..."
                : "Download Unmatched Records"}
            </button>
          </div>
        </div>

        {loadingImports ? (
          <p>Loading payroll imports...</p>
        ) : savedImports.length === 0 ? (
          <p>No payroll imports saved yet.</p>
        ) : (
          <>
            <div className="table-container members-table">
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Import Type</th>
                    <th>Unmatched Members</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {getPageDetails("payroll-imports", savedImports).pageRows.map(
                    (item) => (
                      <tr key={item.id}>
                        <td>
                          {new Date(
                            `${item.payroll_period}-01T00:00:00`,
                          ).toLocaleDateString("en-NG", {
                            month: "long",
                            year: "numeric",
                          })}
                        </td>

                        <td>
                          {item.import_type.charAt(0).toUpperCase() +
                            item.import_type.slice(1)}
                        </td>

                        <td>{item.unmatched_rows}</td>

                        <td>
                          <span className={`status-badge ${item.status}`}>
                            {item.status}
                          </span>
                        </td>

                        <td>
                          {item.status === "previewed" ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleApprovePayrollImport(item.id)
                              }
                              className="btn-primary"
                            >
                              Approve
                            </button>
                          ) : (
                            <span>—</span>
                          )}
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>

            {renderPagination("payroll-imports", savedImports)}
          </>
        )}
      </section>

      {/* UPLOAD MONTHLY PAYROLL */}
      <section className="dashboard-section payroll-upload-section">
        <div className="section-header">
          <div>
            <h2>Upload Monthly Payroll</h2>
            <p>
              Select the payroll Excel file and choose the month you want to
              process.
            </p>
          </div>
        </div>

        <div className="payroll-upload-fields">
          <div>
            <label htmlFor="payroll-period">Payroll Period</label>
            <input
              type="month"
              id="payroll-period"
              name="payroll-period"
              value={payrollPeriod}
              onChange={(event) => setPayrollPeriod(event.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="payroll-file">Payroll Excel File</label>
            <input
              type="file"
              id="payroll-file"
              name="payroll-file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
            />

            {selectedFile && (
              <p className="payroll-selected-file">
                Selected file: {selectedFile.name}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="import-type">Import Type</label>
            <select
              id="import-type"
              value={importType}
              onChange={(event) => setImportType(event.target.value)}
              required
            >
              <option value="savings">Savings</option>
              <option value="loan">Loans</option>
              <option value="commodity">Commodity</option>
            </select>
          </div>
        </div>

        <div className="section-actions payroll-upload-actions">
          <button
            type="button"
            onClick={handleMatchRecords}
            className="btn-primary"
          >
            Match Payroll Records
          </button>
        </div>
      </section>

      {/* PAYROLL FILE PREVIEW */}
      {payrollData.length > 0 && (
        <section className="dashboard-section payroll-preview-section">
          <div className="section-header">
            <div>
              <h2>Payroll File Preview</h2>
              <p>Successfully read {payrollData.length} payroll records.</p>
            </div>
          </div>

          <div className="table-container payroll-table-container">
            <table>
              <thead>
                <tr>
                  {Object.keys(payrollData[0]).map((heading) => (
                    <th key={heading}>{heading}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {getPageDetails("payroll-preview", payrollData).pageRows.map(
                  (record, index) => (
                    <tr key={index}>
                      {Object.keys(payrollData[0]).map((heading) => (
                        <td key={heading}>{String(record[heading])}</td>
                      ))}
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>

          {renderPagination("payroll-preview", payrollData)}
        </section>
      )}

      {/* MATCHING SUMMARY */}
      {matchedRecords.length +
        unmatchedRecords.length +
        duplicateRecords.length >
        0 && (
        <div className="stats-grid">
          <div className="stat-card">
            <h3>Matched Records</h3>
            <h2>{matchedRecords.length}</h2>
          </div>

          <div className="stat-card">
            <h3>Unmatched Records</h3>
            <h2>{unmatchedRecords.length}</h2>
          </div>

          <div className="stat-card">
            <h3>Duplicate Records</h3>
            <h2>{duplicateRecords.length}</h2>
          </div>
        </div>
      )}

      {/* APPROVE PAYROLL CONFIRMATION MODAL */}
      <Modal
        isOpen={!!approvalImportId}
        onClose={() => setApprovalImportId(null)}
        title="Confirm Payroll Approval"
      >
        <div className="payroll-review-section">
          <p>Are you sure you want to approve this payroll import?</p>

          <p>
            This action will process the matched deductions and update the
            relevant member records.
          </p>

          <div className="section-actions payroll-upload-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setApprovalImportId(null)}
            >
              Cancel
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={handleConfirmPayrollApproval}
            >
              Confirm Approval
            </button>
          </div>
        </div>
      </Modal>

      {/* CONFIRM PAYROLL IMPORT MODAL */}
      <Modal
        isOpen={showConfirmation}
        onClose={() => setShowConfirmation(false)}
        title="Confirm Payroll Import"
      >
        <div className="payroll-review-section">
          <p>Please review these details carefully before saving.</p>

          <div className="payroll-confirmation-details">
            <p>
              <strong>Payroll Period:</strong>{" "}
              {payrollPeriod
                ? new Date(`${payrollPeriod}-01T00:00:00`).toLocaleDateString(
                    "en-NG",
                    {
                      month: "long",
                      year: "numeric",
                    },
                  )
                : ""}
            </p>

            <p>
              <strong>Import Type:</strong> {importType}
            </p>

            <p>
              <strong>File Name:</strong> {selectedFile?.name}
            </p>

            <p>
              <strong>Total Records:</strong> {payrollData.length}
            </p>

            <p>
              <strong>Matched Records:</strong> {matchedRecords.length}
            </p>

            <p>
              <strong>Unmatched Records:</strong> {unmatchedRecords.length}
            </p>

            <p>
              <strong>Duplicate Records:</strong> {duplicateRecords.length}
            </p>

            <p>
              <strong>Total Payroll Amount:</strong> ₦
              {totalPayrollAmount.toLocaleString("en-NG", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          </div>

          {unmatchedRecords.length > 0 && (
            <div className="payroll-review-section">
              <h3>Unmatched Payroll Records</h3>

              <p>
                These employees are not yet registered as CoopLedger members.
                You can register them before saving this import.
              </p>

              <div className="table-container payroll-table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Employee Name</th>
                      <th>IPPIS Number</th>
                      <th>File Number</th>
                      <th>Department</th>
                      <th>Amount</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {getPageDetails(
                      "unmatched-payroll",
                      unmatchedRecords,
                    ).pageRows.map((record, index) => (
                      <tr key={index}>
                        <td>{getRecordName(record) || "-"}</td>

                        <td>{getRecordIPPIS(record) || "-"}</td>

                        <td>
                          {record.file_number || record["File Number"] || "-"}
                        </td>

                        <td>
                          {record.department || record["Department"] || "-"}
                        </td>

                        <td>
                          ₦
                          {getPayrollAmount(record).toLocaleString("en-NG", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>

                        <td>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => handleRegisterUnmatched(record)}
                          >
                            Register Member
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {renderPagination("unmatched-payroll", unmatchedRecords)}
            </div>
          )}

          {error && <div className="error-message">{error}</div>}

          <div className="section-actions payroll-upload-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowConfirmation(false)}
              disabled={savingImport}
            >
              Go Back & Correct
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={handleSavePayrollImport}
              disabled={savingImport}
            >
              {savingImport ? "Saving..." : "Confirm & Save"}
            </button>
          </div>
        </div>
      </Modal>

      {/* REGISTER NEW MEMBER MODAL */}
      <Modal
        isOpen={!!registeringRecord}
        onClose={() => {
          if (!savingMember) {
            setRegisteringRecord(null);
            setError("");
          }
        }}
        title="Register New Member"
      >
        <div className="payroll-register-section">
          <p>
            Complete the employee's details to register them with CoopLedger.
          </p>

          <div className="payroll-upload-fields">
            <div>
              <label>Full Name *</label>
              <input
                type="text"
                value={newMemberData.full_name}
                onChange={(event) =>
                  setNewMemberData({
                    ...newMemberData,
                    full_name: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label>IPPIS Number *</label>
              <input
                type="text"
                value={newMemberData.ippis_number}
                onChange={(event) =>
                  setNewMemberData({
                    ...newMemberData,
                    ippis_number: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label>File Number</label>
              <input
                type="text"
                value={newMemberData.file_number}
                onChange={(event) =>
                  setNewMemberData({
                    ...newMemberData,
                    file_number: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label>Department</label>
              <input
                type="text"
                value={newMemberData.department}
                onChange={(event) =>
                  setNewMemberData({
                    ...newMemberData,
                    department: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label>Phone Number</label>
              <input
                type="text"
                value={newMemberData.phone_number}
                onChange={(event) =>
                  setNewMemberData({
                    ...newMemberData,
                    phone_number: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label>Email</label>
              <input
                type="email"
                value={newMemberData.email}
                onChange={(event) =>
                  setNewMemberData({
                    ...newMemberData,
                    email: event.target.value,
                  })
                }
              />
            </div>
          </div>

          {error && <div className="error-message">{error}</div>}

          <div className="section-actions payroll-upload-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={handleSaveNewMember}
              disabled={savingMember}
            >
              {savingMember ? "Saving..." : "Save New Member"}
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setRegisteringRecord(null);
                setError("");
              }}
              disabled={savingMember}
            >
              Cancel
            </button>
          </div>
        </div>
      </Modal>

      {/* PAYROLL NOTICE MODAL */}
      <Modal
        isOpen={noticeModal.isOpen}
        onClose={() =>
          setNoticeModal({
            isOpen: false,
            title: "",
            message: "",
          })
        }
        title={noticeModal.title}
      >
        <div className="payroll-review-section">
          <p>{noticeModal.message}</p>

          <div className="section-actions payroll-upload-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() =>
                setNoticeModal({
                  isOpen: false,
                  title: "",
                  message: "",
                })
              }
            >
              OK
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default Payroll;

import fs from "fs";
import path from "path";
import xlsx from "xlsx";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl) throw new Error("NEXT_PUBLIC_SUPABASE_URL missing in .env.local");
if (!serviceRoleKey) throw new Error("SUPABASE_SERVICE_ROLE_KEY missing in .env.local");

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const importDir = path.join(process.cwd(), "imports", "members");

function clean(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text.length ? text : null;
}

function num(value) {
  if (value === undefined || value === null || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function excelDateToISO(value) {
  if (!value) return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  const serial = Number(value);
  if (!Number.isFinite(serial)) return null;

  const utcDays = Math.floor(serial - 25569);
  const utcValue = utcDays * 86400;
  const date = new Date(utcValue * 1000);

  if (Number.isNaN(date.getTime())) return null;

  return date.toISOString().slice(0, 10);
}

function getCell(rows, row, col) {
  return rows[row]?.[col] ?? null;
}

function sourceSafe(text) {
  return String(text)
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();
}

async function createBatch(totalFiles) {
  const { data, error } = await supabase
    .from("import_batches")
    .insert({
      batch_name: `Excel Member Import ${new Date().toISOString()}`,
      source_folder: importDir,
      total_files: totalFiles,
      status: "running",
    })
    .select("id")
    .single();

  if (error) throw error;

  return data.id;
}

async function updateBatch(batchId, totals, status = "completed") {
  const { error } = await supabase
    .from("import_batches")
    .update({
      imported_files: totals.imported,
      skipped_files: totals.skipped,
      failed_files: totals.failed,
      total_savings: totals.savings,
      total_repayments: totals.repayments,
      total_shares: totals.shares,
      total_raw_rows: totals.rawRows,
      status,
      completed_at: new Date().toISOString(),
    })
    .eq("id", batchId);

  if (error) throw error;
}

async function logFile({
  batchId,
  sourceFile,
  memberNo = null,
  memberName = null,
  status,
  savingsCount = 0,
  repaymentCount = 0,
  shareCount = 0,
  rawCount = 0,
  errorMessage = null,
}) {
  const { error } = await supabase.from("import_file_logs").insert({
    batch_id: batchId,
    source_file: sourceFile,
    member_no: memberNo,
    member_name: memberName,
    status,
    savings_count: savingsCount,
    repayment_count: repaymentCount,
    share_count: shareCount,
    raw_count: rawCount,
    error_message: errorMessage,
  });

  if (error) throw error;
}

async function upsertMember({ memberNo, fullName, address, phone, nominee, sourceFile }) {
  const { data, error } = await supabase
    .from("members")
    .upsert(
      {
        member_no: memberNo,
        full_name: fullName,
        address,
        telephone: phone,
        beneficiary_name: nominee,
        status: "active",
        joined_at: null,
        notes: `Imported from Excel file: ${sourceFile}`,
      },
      {
        onConflict: "member_no",
      },
    )
    .select("id")
    .single();

  if (error) throw error;

  return data.id;
}

async function importFile(filePath, batchId) {
  const sourceFile = path.basename(filePath);

  const workbook = xlsx.readFile(filePath, {
    cellDates: false,
    raw: true,
  });

  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = xlsx.utils.sheet_to_json(firstSheet, {
    header: 1,
    blankrows: false,
    defval: null,
  });

  const fullName = clean(getCell(rows, 0, 1));
  const accountNo = clean(getCell(rows, 1, 1));
  const address = clean(getCell(rows, 2, 1));
  const phone = clean(getCell(rows, 3, 1));
  const nominee = clean(getCell(rows, 4, 1));

  if (!fullName || !accountNo) {
    await logFile({
      batchId,
      sourceFile,
      memberNo: accountNo,
      memberName: fullName,
      status: "skipped",
      errorMessage: "Missing member name or account number.",
    });

    console.log(`⚠️ Skipped ${sourceFile}: missing name or account number`);

    return {
      skipped: true,
      failed: false,
      savingsCount: 0,
      repaymentCount: 0,
      shareCount: 0,
      rawCount: 0,
    };
  }

  const memberNo = String(accountNo);
  const memberId = await upsertMember({
    memberNo,
    fullName,
    address,
    phone,
    nominee,
    sourceFile,
  });

  const sourceCode = sourceSafe(`${memberNo}-${fullName}`);
  const dataRows = rows.slice(11);

  let savingsCount = 0;
  let repaymentCount = 0;
  let shareCount = 0;
  let rawCount = 0;

  const loanRepaymentRows = [];
  const savingsRows = [];
  const shareRows = [];
  const rawRows = [];

  for (let index = 0; index < dataRows.length; index++) {
    const row = dataRows[index];
    const excelRowNumber = index + 12;

    const hasAnyValue = row.some((cell) => cell !== null && cell !== "");
    if (!hasAnyValue) continue;

    const loanDate = excelDateToISO(row[0]);
    const loanCashBook = clean(row[1]);
    const principalRepayment = num(row[8]);
    const interestRepayment = num(row[9]);
    const totalRepayment = num(row[10]);
    const loanBalance = num(row[11]);

    const shareDate = excelDateToISO(row[14]);
    const shareCashBook = clean(row[15]);
    const sharesPurchased = num(row[16]);
    const sharesWithdrawn = num(row[17]);
    const balanceShares = num(row[18]);

    const savingsDate = excelDateToISO(row[19]);
    const savingsDeposit = num(row[20]);
    const savingsWithdrawal = num(row[21]);
    const savingsBalance = num(row[22]);
    const remarks = clean(row[23]);

    rawRows.push({
      member_id: memberId,
      member_no: memberNo,
      member_name: fullName,
      source_file: sourceFile,
      excel_row: excelRowNumber,
      row_data: {
        loan_date: loanDate,
        loan_cash_book: loanCashBook,
        principal_repayment: principalRepayment,
        interest_repayment: interestRepayment,
        total_repayment: totalRepayment,
        loan_balance: loanBalance,
        share_date: shareDate,
        share_cash_book: shareCashBook,
        shares_purchased: sharesPurchased,
        shares_withdrawn: sharesWithdrawn,
        balance_shares: balanceShares,
        savings_date: savingsDate,
        savings_deposit: savingsDeposit,
        savings_withdrawal: savingsWithdrawal,
        savings_balance: savingsBalance,
        remarks,
      },
    });

    if (savingsDate && savingsDeposit > 0) {
      savingsRows.push({
        member_id: memberId,
        transaction_no: `IMP-SVG-${sourceCode}-${excelRowNumber}`,
        type: "deposit",
        amount: savingsDeposit,
        transaction_date: savingsDate,
        description: `Imported savings deposit from ${sourceFile}. Excel balance: Rs ${savingsBalance}`,
        reference_no: loanCashBook || shareCashBook || null,
      });
      savingsCount++;
    }

    if (savingsDate && savingsWithdrawal > 0) {
      savingsRows.push({
        member_id: memberId,
        transaction_no: `IMP-WDL-${sourceCode}-${excelRowNumber}`,
        type: "withdrawal",
        amount: savingsWithdrawal,
        transaction_date: savingsDate,
        description: `Imported savings withdrawal from ${sourceFile}. Excel balance: Rs ${savingsBalance}`,
        reference_no: loanCashBook || shareCashBook || null,
      });
      savingsCount++;
    }

    if (loanDate && principalRepayment > 0) {
      loanRepaymentRows.push({
        excelRowNumber,
        loanDate,
        loanCashBook,
        principalRepayment,
        interestRepayment,
        totalRepayment,
        loanBalance,
      });
    }

    if (shareDate && (sharesPurchased > 0 || sharesWithdrawn > 0 || balanceShares > 0)) {
      shareRows.push({
        member_id: memberId,
        transaction_no: `IMP-SHARE-${sourceCode}-${excelRowNumber}`,
        transaction_date: shareDate,
        cash_book_no: shareCashBook,
        shares_purchased: sharesPurchased,
        shares_withdrawn: sharesWithdrawn,
        balance_shares: balanceShares,
        source_file: sourceFile,
      });
      shareCount++;
    }
  }

  if (rawRows.length > 0) {
    const { error } = await supabase
      .from("excel_import_rows")
      .upsert(rawRows, {
        onConflict: "source_file,member_no,excel_row",
      });

    if (error) throw error;

    rawCount = rawRows.length;
  }

  if (savingsRows.length > 0) {
    const { error } = await supabase
      .from("savings_transactions")
      .upsert(savingsRows, {
        onConflict: "transaction_no",
      });

    if (error) throw error;
  }

  if (shareRows.length > 0) {
    const { error } = await supabase
      .from("share_transactions")
      .upsert(shareRows, {
        onConflict: "transaction_no",
      });

    if (error) throw error;
  }

  if (loanRepaymentRows.length > 0) {
    const totalPrincipalPaid = loanRepaymentRows.reduce(
      (total, row) => total + row.principalRepayment,
      0,
    );

    const lastBalance =
      loanRepaymentRows
        .map((row) => row.loanBalance)
        .filter((value) => value > 0)
        .at(-1) ?? 0;

    const firstLoanDate = loanRepaymentRows[0].loanDate;
    const legacyPrincipal = totalPrincipalPaid + lastBalance;
    const loanNo = `LEGACY-LOAN-${sourceCode}`;

    const { data: loan, error: loanError } = await supabase
      .from("loans")
      .upsert(
        {
          loan_no: loanNo,
          member_id: memberId,
          principal_amount: legacyPrincipal,
          interest_rate: 0,
          repayment_months: Math.max(loanRepaymentRows.length, 1),
          start_date: firstLoanDate,
          expected_end_date: null,
          status: lastBalance > 0 ? "active" : "completed",
          notes: `Legacy loan reconstructed from Excel file: ${sourceFile}. Final Excel balance: Rs ${lastBalance}`,
        },
        {
          onConflict: "loan_no",
        },
      )
      .select("id")
      .single();

    if (loanError) throw loanError;

    const repaymentRows = loanRepaymentRows.map((row) => ({
      repayment_no: `IMP-RPM-${sourceCode}-${row.excelRowNumber}`,
      loan_id: loan.id,
      member_id: memberId,
      amount: row.principalRepayment,
      repayment_date: row.loanDate,
      description: `Imported loan repayment from ${sourceFile}. Interest: Rs ${row.interestRepayment}. Total paid: Rs ${row.totalRepayment}. Excel loan balance: Rs ${row.loanBalance}`,
      reference_no: row.loanCashBook,
    }));

    const { error: repaymentError } = await supabase
      .from("loan_repayments")
      .upsert(repaymentRows, {
        onConflict: "repayment_no",
      });

    if (repaymentError) throw repaymentError;

    repaymentCount = repaymentRows.length;
  }

  await logFile({
    batchId,
    sourceFile,
    memberNo,
    memberName: fullName,
    status: "imported",
    savingsCount,
    repaymentCount,
    shareCount,
    rawCount,
  });

  console.log(
    `✅ ${sourceFile}: member ${memberNo}, savings ${savingsCount}, repayments ${repaymentCount}, shares ${shareCount}, raw rows ${rawCount}`,
  );

  return {
    skipped: false,
    failed: false,
    savingsCount,
    repaymentCount,
    shareCount,
    rawCount,
  };
}

async function main() {
  if (!fs.existsSync(importDir)) {
    throw new Error(`Import folder not found: ${importDir}`);
  }

  const files = fs
    .readdirSync(importDir)
    .filter((file) => file.toLowerCase().endsWith(".xlsx"))
    .map((file) => path.join(importDir, file));

  if (files.length === 0) {
    console.log(`⚠️ No .xlsx files found in ${importDir}`);
    return;
  }

  const batchId = await createBatch(files.length);

  const totals = {
    imported: 0,
    skipped: 0,
    failed: 0,
    savings: 0,
    repayments: 0,
    shares: 0,
    rawRows: 0,
  };

  console.log(`Starting Excel import: ${files.length} files`);

  for (const file of files) {
    const sourceFile = path.basename(file);

    try {
      const result = await importFile(file, batchId);

      if (result.skipped) {
        totals.skipped++;
      } else {
        totals.imported++;
      }

      totals.savings += result.savingsCount;
      totals.repayments += result.repaymentCount;
      totals.shares += result.shareCount;
      totals.rawRows += result.rawCount;
    } catch (error) {
      totals.failed++;

      await logFile({
        batchId,
        sourceFile,
        status: "failed",
        errorMessage: error.message,
      });

      console.error(`❌ Failed: ${sourceFile}`);
      console.error(error.message);
    }
  }

  await updateBatch(batchId, totals, totals.failed > 0 ? "completed_with_errors" : "completed");

  console.log("");
  console.log("Import completed");
  console.log("Imported:", totals.imported);
  console.log("Skipped:", totals.skipped);
  console.log("Failed:", totals.failed);
}

main().catch((error) => {
  console.error("Fatal import error:", error.message);
  process.exit(1);
});
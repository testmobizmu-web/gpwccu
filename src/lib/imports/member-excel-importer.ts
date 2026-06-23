import * as XLSX from "xlsx";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

type ExcelImportInsert =
  Database["public"]["Tables"]["excel_import_rows"]["Insert"];
type SavingsInsert =
  Database["public"]["Tables"]["savings_transactions"]["Insert"];
type ShareInsert =
  Database["public"]["Tables"]["share_transactions"]["Insert"];

/** Intermediate shape captured per loan-repayment row before the legacy loan is created. */
type LoanRepaymentDraft = {
  excelRowNumber: number;
  loanDate: string;
  loanCashBook: string | null;
  principalRepayment: number;
  interestRepayment: number;
  totalRepayment: number;
  loanBalance: number;
};

type ImportResult = {
  skipped: boolean;
  failed: boolean;
  memberNo: string | null;
  memberName: string | null;
  savingsCount: number;
  repaymentCount: number;
  shareCount: number;
  rawCount: number;
};

function clean(value: unknown) {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text.length ? text : null;
}

function num(value: unknown) {
  if (value === undefined || value === null || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function excelDateToISO(value: unknown) {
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

function getCell(rows: unknown[][], row: number, col: number) {
  return rows[row]?.[col] ?? null;
}

function sourceSafe(text: string) {
  return text
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();
}

async function logSkippedFile({
  batchId,
  sourceFile,
  memberNo,
  memberName,
  errorMessage,
}: {
  batchId: string;
  sourceFile: string;
  memberNo: string | null;
  memberName: string | null;
  errorMessage: string;
}) {
  const supabase = createAdminClient();

  await supabase.from("import_file_logs").insert({
    batch_id: batchId,
    source_file: sourceFile,
    last_source_file: sourceFile,
    member_no: memberNo,
    member_name: memberName,
    status: "skipped",
    savings_count: 0,
    repayment_count: 0,
    share_count: 0,
    raw_count: 0,
    error_message: errorMessage,
    import_count: 1,
    last_imported_at: new Date().toISOString(),
  });
}

async function upsertLatestFileLog({
  batchId,
  sourceFile,
  memberNo,
  memberName,
  savingsCount,
  repaymentCount,
  shareCount,
  rawCount,
}: {
  batchId: string;
  sourceFile: string;
  memberNo: string;
  memberName: string;
  savingsCount: number;
  repaymentCount: number;
  shareCount: number;
  rawCount: number;
}) {
  const supabase = createAdminClient();

  const { data: existing } = await supabase
    .from("import_file_logs")
    .select("id,import_count")
    .eq("member_no", memberNo)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("import_file_logs")
      .update({
        batch_id: batchId,
        source_file: sourceFile,
        last_source_file: sourceFile,
        member_name: memberName,
        status: "imported",
        savings_count: savingsCount,
        repayment_count: repaymentCount,
        share_count: shareCount,
        raw_count: rawCount,
        error_message: null,
        import_count: Number(existing.import_count ?? 0) + 1,
        imported_at: new Date().toISOString(),
        last_imported_at: new Date().toISOString(),
      })
      .eq("id", existing.id);

    if (error) throw error;
    return;
  }

  const { error } = await supabase.from("import_file_logs").insert({
    batch_id: batchId,
    source_file: sourceFile,
    last_source_file: sourceFile,
    member_no: memberNo,
    member_name: memberName,
    status: "imported",
    savings_count: savingsCount,
    repayment_count: repaymentCount,
    share_count: shareCount,
    raw_count: rawCount,
    error_message: null,
    import_count: 1,
    last_imported_at: new Date().toISOString(),
  });

  if (error) throw error;
}

async function clearPreviousImportedMemberData(memberId: string) {
  const supabase = createAdminClient();

  await supabase
    .from("excel_import_rows")
    .delete()
    .eq("member_id", memberId);

  await supabase
    .from("savings_transactions")
    .delete()
    .eq("member_id", memberId)
    .like("transaction_no", "IMP-%");

  await supabase
    .from("share_transactions")
    .delete()
    .eq("member_id", memberId)
    .like("transaction_no", "IMP-%");

  const { data: legacyLoans } = await supabase
    .from("loans")
    .select("id")
    .eq("member_id", memberId)
    .like("loan_no", "LEGACY-LOAN-%");

  const loanIds = (legacyLoans ?? []).map((loan) => loan.id);

  if (loanIds.length > 0) {
    await supabase
      .from("loan_repayments")
      .delete()
      .in("loan_id", loanIds);

    await supabase
      .from("loans")
      .delete()
      .in("id", loanIds);
  }
}

export async function importMemberExcelBuffer({
  buffer,
  sourceFile,
  batchId,
}: {
  buffer: Buffer;
  sourceFile: string;
  batchId: string;
}): Promise<ImportResult> {
  const supabase = createAdminClient();

  const workbook = XLSX.read(buffer, {
    type: "buffer",
    cellDates: false,
    raw: true,
  });

  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(firstSheet, {
    header: 1,
    blankrows: false,
    defval: null,
  }) as unknown[][];

  const fullName = clean(getCell(rows, 0, 1));
  const accountNo = clean(getCell(rows, 1, 1));
  const address = clean(getCell(rows, 2, 1));
  const phone = clean(getCell(rows, 3, 1));
  const nominee = clean(getCell(rows, 4, 1));

  if (!fullName || !accountNo) {
    await logSkippedFile({
      batchId,
      sourceFile,
      memberNo: accountNo,
      memberName: fullName,
      errorMessage: "Missing member name or account number.",
    });

    return {
      skipped: true,
      failed: false,
      memberNo: accountNo,
      memberName: fullName,
      savingsCount: 0,
      repaymentCount: 0,
      shareCount: 0,
      rawCount: 0,
    };
  }

  const memberNo = String(accountNo);
  const memberName = String(fullName);

  const { data: member, error: memberError } = await supabase
    .from("members")
    .upsert(
      {
        member_no: memberNo,
        full_name: memberName,
        address,
        telephone: phone,
        beneficiary_name: nominee,
        status: "active",
        notes: `Latest Excel import file: ${sourceFile}`,
      },
      {
        onConflict: "member_no",
      },
    )
    .select("id")
    .single();

  if (memberError) throw memberError;

  const memberId = member.id as string;

  await clearPreviousImportedMemberData(memberId);

  const sourceCode = sourceSafe(`${memberNo}-${memberName}`);
  const dataRows = rows.slice(11);

  const rawRows: ExcelImportInsert[] = [];
  const savingsRows: SavingsInsert[] = [];
  const shareRows: ShareInsert[] = [];
  const loanRepaymentRows: LoanRepaymentDraft[] = [];

  let savingsCount = 0;
  let repaymentCount = 0;
  let shareCount = 0;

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
      member_name: memberName,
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
    const { error } = await supabase.from("excel_import_rows").insert(rawRows);
    if (error) throw error;
  }

  if (savingsRows.length > 0) {
    const { error } = await supabase.from("savings_transactions").insert(savingsRows);
    if (error) throw error;
  }

  if (shareRows.length > 0) {
    const { error } = await supabase.from("share_transactions").insert(shareRows);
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
      .insert({
        loan_no: loanNo,
        member_id: memberId,
        principal_amount: legacyPrincipal,
        interest_rate: 0,
        repayment_months: Math.max(loanRepaymentRows.length, 1),
        start_date: firstLoanDate,
        expected_end_date: null,
        status: lastBalance > 0 ? "active" : "completed",
        notes: `Legacy loan reconstructed from latest Excel file: ${sourceFile}. Final Excel balance: Rs ${lastBalance}`,
      })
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
      .insert(repaymentRows);

    if (repaymentError) throw repaymentError;

    repaymentCount = repaymentRows.length;
  }

  await upsertLatestFileLog({
    batchId,
    sourceFile,
    memberNo,
    memberName,
    savingsCount,
    repaymentCount,
    shareCount,
    rawCount: rawRows.length,
  });

  return {
    skipped: false,
    failed: false,
    memberNo,
    memberName,
    savingsCount,
    repaymentCount,
    shareCount,
    rawCount: rawRows.length,
  };
}
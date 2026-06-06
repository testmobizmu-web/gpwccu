import {
  Banknote,
  BookOpenCheck,
  CalendarDays,
  Download,
  FileBarChart,
  FileText,
  Landmark,
  PiggyBank,
  Printer,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserRound,
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type MemberRow = {
  id: string;
  member_no: string;
  full_name: string;
  telephone: string | null;
  address: string | null;
  beneficiary_name: string | null;
};

type SavingsTransaction = {
  id: string;
  member_id: string;
  transaction_no: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
  transaction_date: string;
  description: string | null;
  members: {
    member_no: string;
    full_name: string;
  } | null;
};

type LoanRow = {
  id: string;
  member_id: string;
  loan_no: string;
  principal_amount: number;
  repayment_months: number;
  start_date: string;
  expected_end_date: string | null;
  status: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
};

type LoanRepayment = {
  id: string;
  member_id: string;
  loan_id: string;
  repayment_no: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  members: {
    member_no: string;
    full_name: string;
  } | null;
  loans: {
    loan_no: string;
  } | null;
};

type CashbookEntry = {
  id: string;
  entry_no: string;
  entry_type: "income" | "expense" | "transfer" | "adjustment";
  entry_date: string;
  category: string;
  description: string;
  debit: number;
  credit: number;
};

function getMonthKey(date: string) {
  return new Date(date).toISOString().slice(0, 7);
}

function formatMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);

  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

function getCurrentMonthKey() {
  return new Date().toISOString().slice(0, 7);
}

async function getReportsData(searchParams: {
  month?: string;
  member?: string;
}) {
  const supabase = await createClient();

  const selectedMonth = searchParams.month || getCurrentMonthKey();
  const selectedMemberId = searchParams.member || "";

  const [
    membersResult,
    savingsResult,
    loansResult,
    repaymentsResult,
    cashbookResult,
  ] = await Promise.all([
    supabase
      .from("members")
      .select("id,member_no,full_name,telephone,address,beneficiary_name")
      .order("full_name", { ascending: true }),

    supabase
      .from("savings_transactions")
      .select(
        `
        id,
        member_id,
        transaction_no,
        type,
        amount,
        transaction_date,
        description,
        members (
          member_no,
          full_name
        )
      `,
      )
      .order("transaction_date", { ascending: false }),

    supabase
      .from("loans")
      .select(
        `
        id,
        member_id,
        loan_no,
        principal_amount,
        repayment_months,
        start_date,
        expected_end_date,
        status,
        members (
          member_no,
          full_name
        )
      `,
      )
      .order("start_date", { ascending: false }),

    supabase
      .from("loan_repayments")
      .select(
        `
        id,
        member_id,
        loan_id,
        repayment_no,
        amount,
        repayment_date,
        description,
        members (
          member_no,
          full_name
        ),
        loans (
          loan_no
        )
      `,
      )
      .order("repayment_date", { ascending: false }),

    supabase
      .from("cashbook_entries")
      .select(
        `
        id,
        entry_no,
        entry_type,
        entry_date,
        category,
        description,
        debit,
        credit
      `,
      )
      .order("entry_date", { ascending: false }),
  ]);

  if (membersResult.error) throw new Error(membersResult.error.message);
  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);
  if (cashbookResult.error) throw new Error(cashbookResult.error.message);

  const members = (membersResult.data ?? []) as MemberRow[];

  type RawSavingsTransaction = Omit<SavingsTransaction, "members"> & {
    members:
      | {
          member_no: string;
          full_name: string;
        }
      | {
          member_no: string;
          full_name: string;
        }[]
      | null;
  };

  type RawLoanRow = Omit<LoanRow, "members"> & {
    members:
      | {
          member_no: string;
          full_name: string;
        }
      | {
          member_no: string;
          full_name: string;
        }[]
      | null;
  };

  type RawLoanRepayment = Omit<LoanRepayment, "members" | "loans"> & {
    members:
      | {
          member_no: string;
          full_name: string;
        }
      | {
          member_no: string;
          full_name: string;
        }[]
      | null;
    loans:
      | {
          loan_no: string;
        }
      | {
          loan_no: string;
        }[]
      | null;
  };

  const savings = ((savingsResult.data ?? []) as unknown as RawSavingsTransaction[]).map(
    (item) => ({
      ...item,
      members: Array.isArray(item.members) ? item.members[0] ?? null : item.members,
    }),
  );

  const loans = ((loansResult.data ?? []) as unknown as RawLoanRow[]).map((loan) => ({
    ...loan,
    members: Array.isArray(loan.members) ? loan.members[0] ?? null : loan.members,
  }));

  const repayments = ((repaymentsResult.data ?? []) as unknown as RawLoanRepayment[]).map(
    (repayment) => ({
      ...repayment,
      members: Array.isArray(repayment.members)
        ? repayment.members[0] ?? null
        : repayment.members,
      loans: Array.isArray(repayment.loans)
        ? repayment.loans[0] ?? null
        : repayment.loans,
    }),
  );

  const cashbook = (cashbookResult.data ?? []) as CashbookEntry[];

  const monthlySavings = savings.filter(
    (item) => getMonthKey(item.transaction_date) === selectedMonth,
  );

  const monthlyLoans = loans.filter(
    (item) => getMonthKey(item.start_date) === selectedMonth,
  );

  const monthlyRepayments = repayments.filter(
    (item) => getMonthKey(item.repayment_date) === selectedMonth,
  );

  const monthlyCashbook = cashbook.filter(
    (item) => getMonthKey(item.entry_date) === selectedMonth,
  );

  const totalSavingsDeposits = savings.reduce((total, item) => {
    if (item.type === "deposit" || item.type === "adjustment") {
      return total + Number(item.amount ?? 0);
    }

    return total;
  }, 0);

  const totalWithdrawals = savings.reduce((total, item) => {
    if (item.type === "withdrawal") {
      return total + Number(item.amount ?? 0);
    }

    return total;
  }, 0);

  const netSavings = totalSavingsDeposits - totalWithdrawals;

  const totalLoanPrincipal = loans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const totalLoanRepayments = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const outstandingLoans = Math.max(totalLoanPrincipal - totalLoanRepayments, 0);

  const cashbookDebit = cashbook.reduce(
    (total, entry) => total + Number(entry.debit ?? 0),
    0,
  );

  const cashbookCredit = cashbook.reduce(
    (total, entry) => total + Number(entry.credit ?? 0),
    0,
  );

  const cashbookBalance = cashbookDebit - cashbookCredit;

  const monthlyDeposits = monthlySavings.reduce((total, item) => {
    if (item.type === "deposit" || item.type === "adjustment") {
      return total + Number(item.amount ?? 0);
    }

    return total;
  }, 0);

  const monthlyWithdrawals = monthlySavings.reduce((total, item) => {
    if (item.type === "withdrawal") {
      return total + Number(item.amount ?? 0);
    }

    return total;
  }, 0);

  const monthlyLoansIssued = monthlyLoans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const monthlyRepaymentsTotal = monthlyRepayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const monthlyCashIn = monthlyCashbook.reduce(
    (total, entry) => total + Number(entry.debit ?? 0),
    0,
  );

  const monthlyCashOut = monthlyCashbook.reduce(
    (total, entry) => total + Number(entry.credit ?? 0),
    0,
  );

  const selectedMember = members.find((member) => member.id === selectedMemberId) ?? null;

  const memberSavings = selectedMemberId
    ? savings.filter((item) => item.member_id === selectedMemberId)
    : [];

  const memberLoans = selectedMemberId
    ? loans.filter((item) => item.member_id === selectedMemberId)
    : [];

  const memberRepayments = selectedMemberId
    ? repayments.filter((item) => item.member_id === selectedMemberId)
    : [];

  const memberSavingsBalance = memberSavings.reduce((total, item) => {
    const amount = Number(item.amount ?? 0);

    if (item.type === "withdrawal") {
      return total - amount;
    }

    return total + amount;
  }, 0);

  const memberLoanPrincipal = memberLoans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const memberLoanPaid = memberRepayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const memberLoanBalance = Math.max(memberLoanPrincipal - memberLoanPaid, 0);

  const memberStatementItems = [
    ...memberSavings.map((item) => ({
      id: item.id,
      date: item.transaction_date,
      type:
        item.type === "withdrawal"
          ? "Savings Withdrawal"
          : item.type === "adjustment"
            ? "Savings Adjustment"
            : "Savings Deposit",
      reference: item.transaction_no,
      description: item.description ?? "Savings transaction",
      debit: item.type === "withdrawal" ? Number(item.amount) : 0,
      credit: item.type === "withdrawal" ? 0 : Number(item.amount),
    })),
    ...memberLoans.map((item) => ({
      id: item.id,
      date: item.start_date,
      type: "Loan Disbursement",
      reference: item.loan_no,
      description: `${item.repayment_months} months loan`,
      debit: Number(item.principal_amount),
      credit: 0,
    })),
    ...memberRepayments.map((item) => ({
      id: item.id,
      date: item.repayment_date,
      type: "Loan Repayment",
      reference: item.repayment_no,
      description: item.description ?? "Loan repayment",
      debit: 0,
      credit: Number(item.amount),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const simplifiedAssets =
    netSavings + cashbookBalance + Math.max(totalLoanRepayments, 0);

  const simplifiedLiabilities = outstandingLoans;

  const simplifiedEquity = simplifiedAssets - simplifiedLiabilities;

  return {
    members,
    selectedMonth,
    selectedMemberId,
    selectedMember,

    totalSavingsDeposits,
    totalWithdrawals,
    netSavings,
    totalLoanPrincipal,
    totalLoanRepayments,
    outstandingLoans,
    cashbookDebit,
    cashbookCredit,
    cashbookBalance,

    monthlySavings,
    monthlyLoans,
    monthlyRepayments,
    monthlyCashbook,
    monthlyDeposits,
    monthlyWithdrawals,
    monthlyLoansIssued,
    monthlyRepaymentsTotal,
    monthlyCashIn,
    monthlyCashOut,

    memberSavingsBalance,
    memberLoanPrincipal,
    memberLoanPaid,
    memberLoanBalance,
    memberStatementItems,

    simplifiedAssets,
    simplifiedLiabilities,
    simplifiedEquity,
  };
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof FileBarChart;
}) {
  return (
    <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-slate-500">{title}</p>
          <h3 className="mt-3 text-2xl font-black tracking-tight text-[#061528]">
            {value}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
        </div>

        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#061528] text-white shadow-lg">
          <Icon className="h-6 w-6 text-sky-300" />
        </div>
      </div>
    </div>
  );
}

function ReportLine({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-2xl px-4 py-3 ${
        strong ? "bg-[#061528] text-white" : "bg-slate-50 text-slate-700"
      }`}
    >
      <p className="text-sm font-bold">{label}</p>
      <p className={`text-sm ${strong ? "font-black text-sky-200" : "font-black text-[#061528]"}`}>
        {value}
      </p>
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; member?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getReportsData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <FileBarChart className="h-4 w-4" />
                Financial Reports & Statements
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Reports
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Generate financial summaries, monthly savings and loan reports,
                simplified balance sheet and member statements.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Current Month</p>
              <p className="mt-2 text-3xl font-black">{formatMonth(data.selectedMonth)}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
        <form className="grid gap-4 lg:grid-cols-[1fr_1.5fr_auto_auto] lg:items-end">
          <label className="block">
            <span className="mb-2 block text-sm font-bold text-slate-700">
              Report Month
            </span>
            <input
              type="month"
              name="month"
              defaultValue={data.selectedMonth}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-bold text-slate-700">
              Member Statement
            </span>
            <select
              name="member"
              defaultValue={data.selectedMemberId}
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
            >
              <option value="">Select member for statement</option>
              {data.members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.member_no} — {member.full_name}
                </option>
              ))}
            </select>
          </label>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black text-white"
          >
            <Search className="h-4 w-4 text-sky-300" />
            Generate
          </button>

          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-black text-[#061528] shadow-sm"
          >
            <Printer className="h-4 w-4 text-sky-600" />
            Print
          </button>
        </form>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Net Savings"
          value={formatCurrency(data.netSavings)}
          subtitle="Total deposits minus withdrawals"
          icon={PiggyBank}
        />

        <StatCard
          title="Outstanding Loans"
          value={formatCurrency(data.outstandingLoans)}
          subtitle="Loan principal minus repayments"
          icon={Landmark}
        />

        <StatCard
          title="Cash Book Balance"
          value={formatCurrency(data.cashbookBalance)}
          subtitle="Cash book debit minus credit"
          icon={Banknote}
        />

        <StatCard
          title="Total Repayments"
          value={formatCurrency(data.totalLoanRepayments)}
          subtitle="All loan repayments received"
          icon={WalletCards}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Monthly Savings Report
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            {formatMonth(data.selectedMonth)}
          </h2>

          <div className="mt-6 space-y-3">
            <ReportLine
              label="Savings Deposits"
              value={formatCurrency(data.monthlyDeposits)}
            />
            <ReportLine
              label="Withdrawals"
              value={formatCurrency(data.monthlyWithdrawals)}
            />
            <ReportLine
              label="Net Monthly Savings"
              value={formatCurrency(data.monthlyDeposits - data.monthlyWithdrawals)}
              strong
            />
          </div>

          <div className="mt-5 rounded-3xl bg-slate-50 p-4">
            <p className="text-sm font-bold text-slate-500">
              Transactions this month
            </p>
            <p className="mt-2 text-3xl font-black text-[#061528]">
              {data.monthlySavings.length}
            </p>
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Monthly Loan Report
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Loans & Repayments
          </h2>

          <div className="mt-6 space-y-3">
            <ReportLine
              label="Loans Issued"
              value={formatCurrency(data.monthlyLoansIssued)}
            />
            <ReportLine
              label="Repayments Received"
              value={formatCurrency(data.monthlyRepaymentsTotal)}
            />
            <ReportLine
              label="Net Loan Movement"
              value={formatCurrency(data.monthlyLoansIssued - data.monthlyRepaymentsTotal)}
              strong
            />
          </div>

          <div className="mt-5 rounded-3xl bg-slate-50 p-4">
            <p className="text-sm font-bold text-slate-500">
              Loans issued this month
            </p>
            <p className="mt-2 text-3xl font-black text-[#061528]">
              {data.monthlyLoans.length}
            </p>
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Cash Book Report
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Income & Expenses
          </h2>

          <div className="mt-6 space-y-3">
            <ReportLine
              label="Cash In"
              value={formatCurrency(data.monthlyCashIn)}
            />
            <ReportLine
              label="Cash Out"
              value={formatCurrency(data.monthlyCashOut)}
            />
            <ReportLine
              label="Monthly Cash Balance"
              value={formatCurrency(data.monthlyCashIn - data.monthlyCashOut)}
              strong
            />
          </div>

          <div className="mt-5 rounded-3xl bg-slate-50 p-4">
            <p className="text-sm font-bold text-slate-500">
              Cash book entries
            </p>
            <p className="mt-2 text-3xl font-black text-[#061528]">
              {data.monthlyCashbook.length}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Simplified Balance Sheet
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Cooperative Position
          </h2>

          <div className="mt-6 space-y-5">
            <div>
              <p className="mb-3 text-sm font-black text-[#061528]">
                Assets
              </p>
              <div className="space-y-3">
                <ReportLine
                  label="Net Member Savings"
                  value={formatCurrency(data.netSavings)}
                />
                <ReportLine
                  label="Cash Book Balance"
                  value={formatCurrency(data.cashbookBalance)}
                />
                <ReportLine
                  label="Loan Repayments Collected"
                  value={formatCurrency(data.totalLoanRepayments)}
                />
                <ReportLine
                  label="Total Simplified Assets"
                  value={formatCurrency(data.simplifiedAssets)}
                  strong
                />
              </div>
            </div>

            <div>
              <p className="mb-3 text-sm font-black text-[#061528]">
                Liabilities / Outstanding
              </p>
              <div className="space-y-3">
                <ReportLine
                  label="Outstanding Loan Balance"
                  value={formatCurrency(data.simplifiedLiabilities)}
                />
                <ReportLine
                  label="Simplified Net Position"
                  value={formatCurrency(data.simplifiedEquity)}
                  strong
                />
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-3xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm font-semibold leading-6 text-amber-800">
              This is a simplified management balance sheet for internal reporting.
              A final statutory balance sheet should be reviewed by the cooperative’s accountant/auditor.
            </p>
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Member Statement
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                {data.selectedMember
                  ? data.selectedMember.full_name
                  : "Select a Member"}
              </h2>
            </div>

            <button
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-[#061528] shadow-sm"
            >
              <Download className="h-4 w-4 text-sky-600" />
              Export
            </button>
          </div>

          {!data.selectedMember ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <UserRound className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">
                No member selected
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Select a member above to generate their statement.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-bold text-slate-500">Savings Balance</p>
                  <p className="mt-1 text-lg font-black text-emerald-600">
                    {formatCurrency(data.memberSavingsBalance)}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-bold text-slate-500">Loan Balance</p>
                  <p className="mt-1 text-lg font-black text-red-600">
                    {formatCurrency(data.memberLoanBalance)}
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4">
                  <p className="text-xs font-bold text-slate-500">Loan Eligibility</p>
                  <p className="mt-1 text-lg font-black text-sky-700">
                    {formatCurrency(data.memberSavingsBalance * 2.5)}
                  </p>
                </div>
              </div>

              {data.memberStatementItems.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <FileText className="mx-auto h-10 w-10 text-slate-400" />
                  <h3 className="mt-3 text-base font-black text-[#061528]">
                    No statement activity
                  </h3>
                  <p className="mt-2 text-sm text-slate-500">
                    This member has no transactions yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.memberStatementItems.map((item) => (
                    <div
                      key={`${item.type}-${item.id}`}
                      className="rounded-2xl border border-slate-100 bg-slate-50 p-4"
                    >
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-black text-[#061528]">{item.type}</p>
                            <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200">
                              {item.reference}
                            </span>
                          </div>

                          <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-500">
                            <CalendarDays className="h-4 w-4 text-slate-400" />
                            {formatDate(item.date)}
                          </p>

                          <p className="mt-2 text-sm leading-6 text-slate-500">
                            {item.description}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-right">
                          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                            <p className="text-xs font-bold text-slate-500">Debit</p>
                            <p className="mt-1 font-black text-red-600">
                              {item.debit ? formatCurrency(item.debit) : "—"}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                            <p className="text-xs font-bold text-slate-500">Credit</p>
                            <p className="mt-1 font-black text-emerald-600">
                              {item.credit ? formatCurrency(item.credit) : "—"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 rounded-2xl bg-[#061528] px-4 py-3 text-xs font-black text-white">
                <ShieldCheck className="h-4 w-4 text-sky-300" />
                Statement generated from audit-protected records
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Monthly Savings Ledger
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Savings Transactions
          </h2>

          <div className="mt-5 space-y-3">
            {data.monthlySavings.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <BookOpenCheck className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-bold text-slate-500">
                  No savings transactions for this month.
                </p>
              </div>
            ) : (
              data.monthlySavings.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4"
                >
                  <div>
                    <p className="font-black text-[#061528]">
                      {item.members?.full_name ?? "Member"}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-500">
                      {item.transaction_no} • {formatDate(item.transaction_date)}
                    </p>
                  </div>

                  <p
                    className={`font-black ${
                      item.type === "withdrawal" ? "text-red-600" : "text-emerald-600"
                    }`}
                  >
                    {item.type === "withdrawal" ? "-" : "+"}
                    {formatCurrency(item.amount)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Monthly Loan Ledger
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Loans & Repayments
          </h2>

          <div className="mt-5 space-y-3">
            {[...data.monthlyLoans, ...data.monthlyRepayments].length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <Landmark className="mx-auto h-10 w-10 text-slate-400" />
                <p className="mt-3 text-sm font-bold text-slate-500">
                  No loan activity for this month.
                </p>
              </div>
            ) : (
              [
                ...data.monthlyLoans.map((loan) => ({
                  id: loan.id,
                  date: loan.start_date,
                  member: loan.members?.full_name ?? "Member",
                  reference: loan.loan_no,
                  label: "Loan Issued",
                  amount: Number(loan.principal_amount),
                  tone: "text-red-600",
                  sign: "-",
                })),
                ...data.monthlyRepayments.map((repayment) => ({
                  id: repayment.id,
                  date: repayment.repayment_date,
                  member: repayment.members?.full_name ?? "Member",
                  reference: repayment.repayment_no,
                  label: "Repayment",
                  amount: Number(repayment.amount),
                  tone: "text-emerald-600",
                  sign: "+",
                })),
              ]
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .slice(0, 8)
                .map((item) => (
                  <div
                    key={`${item.label}-${item.id}`}
                    className="flex items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4"
                  >
                    <div>
                      <p className="font-black text-[#061528]">{item.member}</p>
                      <p className="mt-1 text-sm font-semibold text-slate-500">
                        {item.label} • {item.reference} • {formatDate(item.date)}
                      </p>
                    </div>

                    <p className={`font-black ${item.tone}`}>
                      {item.sign}
                      {formatCurrency(item.amount)}
                    </p>
                  </div>
                ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

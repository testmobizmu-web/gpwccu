import { revalidatePath } from "next/cache";
import {
  AlertTriangle,
  BadgeDollarSign,
  CalendarDays,
  Calculator,
  ClipboardCheck,
  Landmark,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { addMonths, format } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type MemberOption = {
  id: string;
  member_no: string;
  full_name: string;
};

type SavingsRow = {
  member_id: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
};

type LoanRow = {
  id: string;
  loan_no: string;
  principal_amount: number;
  interest_rate: number;
  repayment_months: number;
  start_date: string;
  expected_end_date: string | null;
  status: string;
  notes: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
};

type RepaymentRow = {
  loan_id: string;
  amount: number;
};

function getText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getNumber(formData: FormData, key: string) {
  const value = formData.get(key);
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

async function getMemberSavingsBalance(memberId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("savings_transactions")
    .select("type,amount")
    .eq("member_id", memberId);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).reduce((total, row) => {
    const amount = Number(row.amount ?? 0);

    if (row.type === "withdrawal") {
      return total - amount;
    }

    return total + amount;
  }, 0);
}

async function createLoan(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const memberId = getText(formData, "member_id");
  const principalAmount = getNumber(formData, "principal_amount");
  const interestRate = getNumber(formData, "interest_rate");
  const repaymentMonths = Math.trunc(getNumber(formData, "repayment_months"));
  const startDate = getText(formData, "start_date") ?? new Date().toISOString().slice(0, 10);

  if (!memberId) {
    throw new Error("Please select a member.");
  }

  if (principalAmount <= 0) {
    throw new Error("Loan amount must be greater than zero.");
  }

  if (repaymentMonths <= 0) {
    throw new Error("Repayment period must be at least 1 month.");
  }

  const savingsBalance = await getMemberSavingsBalance(memberId);
  const eligibleAmount = savingsBalance * 2.5;

  if (principalAmount > eligibleAmount) {
    throw new Error(
      `Loan denied. Maximum eligible loan is ${formatCurrency(eligibleAmount)} based on savings of ${formatCurrency(savingsBalance)}.`,
    );
  }

  const loanNo = `LOAN-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;
  const expectedEndDate = format(addMonths(new Date(startDate), repaymentMonths), "yyyy-MM-dd");

  const { data: loan, error } = await supabase
    .from("loans")
    .insert({
      loan_no: loanNo,
      member_id: memberId,
      principal_amount: principalAmount,
      interest_rate: interestRate,
      repayment_months: repaymentMonths,
      start_date: startDate,
      expected_end_date: expectedEndDate,
      status: "active",
      notes: getText(formData, "notes"),
      approved_by: user.id,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  const monthlyAmount = Number((principalAmount / repaymentMonths).toFixed(2));
  const scheduleRows = Array.from({ length: repaymentMonths }).map((_, index) => ({
    loan_id: loan.id,
    installment_no: index + 1,
    due_date: format(addMonths(new Date(startDate), index + 1), "yyyy-MM-dd"),
    expected_amount:
      index + 1 === repaymentMonths
        ? Number((principalAmount - monthlyAmount * (repaymentMonths - 1)).toFixed(2))
        : monthlyAmount,
  }));

  await supabase.from("loan_payment_schedules").insert(scheduleRows);

  await supabase.from("receipts").insert({
    receipt_no: receiptNo,
    receipt_type: "loan_disbursement",
    member_id: memberId,
    loan_id: loan.id,
    amount: principalAmount,
    issued_by: user.id,
    notes: "Auto-generated loan disbursement receipt",
  });

  revalidatePath("/admin/loans");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function getLoansData(searchParams: { q?: string }) {
  const supabase = await createClient();

  const [membersResult, savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("members")
      .select("id,member_no,full_name")
      .eq("status", "active")
      .order("full_name", { ascending: true }),

    supabase.from("savings_transactions").select("member_id,type,amount"),

    supabase
      .from("loans")
      .select(
        `
        id,
        loan_no,
        principal_amount,
        interest_rate,
        repayment_months,
        start_date,
        expected_end_date,
        status,
        notes,
        created_at,
        members (
          member_no,
          full_name
        )
      `,
      )
      .order("created_at", { ascending: false })
      .limit(100),

    supabase.from("loan_repayments").select("loan_id,amount"),
  ]);

  const savingsRows = (savingsResult.data ?? []) as SavingsRow[];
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

const loans = ((loansResult.data ?? []) as unknown as RawLoanRow[]).map((loan) => ({
  ...loan,
  members: Array.isArray(loan.members) ? loan.members[0] ?? null : loan.members,
}));
  const repaymentRows = (repaymentsResult.data ?? []) as RepaymentRow[];

  const savingsByMember = new Map<string, number>();
  const repaymentsByLoan = new Map<string, number>();

  for (const row of savingsRows) {
    const current = savingsByMember.get(row.member_id) ?? 0;
    const amount = Number(row.amount ?? 0);

    savingsByMember.set(
      row.member_id,
      row.type === "withdrawal" ? current - amount : current + amount,
    );
  }

  for (const row of repaymentRows) {
    const current = repaymentsByLoan.get(row.loan_id) ?? 0;
    repaymentsByLoan.set(row.loan_id, current + Number(row.amount ?? 0));
  }

  const memberOptions = ((membersResult.data ?? []) as MemberOption[]).map((member) => {
    const savingsBalance = savingsByMember.get(member.id) ?? 0;

    return {
      ...member,
      savingsBalance,
      eligibleAmount: savingsBalance * 2.5,
    };
  });

  let enrichedLoans = loans.map((loan) => {
    const paidAmount = repaymentsByLoan.get(loan.id) ?? 0;
    const balance = Math.max(Number(loan.principal_amount ?? 0) - paidAmount, 0);

    return {
      ...loan,
      paidAmount,
      balance,
    };
  });

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    enrichedLoans = enrichedLoans.filter((loan) => {
      return (
        loan.loan_no.toLowerCase().includes(q) ||
        loan.members?.full_name.toLowerCase().includes(q) ||
        loan.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const activeLoans = enrichedLoans.filter((loan) =>
    ["approved", "active", "defaulted"].includes(loan.status),
  );

  const totalPrincipal = enrichedLoans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const totalPaid = enrichedLoans.reduce((total, loan) => total + loan.paidAmount, 0);
  const totalBalance = enrichedLoans.reduce((total, loan) => total + loan.balance, 0);

  return {
    members: memberOptions,
    loans: enrichedLoans,
    activeLoansCount: activeLoans.length,
    totalPrincipal,
    totalPaid,
    totalBalance,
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
  icon: typeof Landmark;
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

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "completed"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : status === "active" || status === "approved"
        ? "bg-sky-50 text-sky-700 ring-sky-200"
        : status === "defaulted"
          ? "bg-red-50 text-red-700 ring-red-200"
          : "bg-slate-50 text-slate-600 ring-slate-200";

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${style}`}>
      {status}
    </span>
  );
}

export default async function LoansPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getLoansData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <Landmark className="h-4 w-4" />
                Loan Management
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Member Loans
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Create loans, validate eligibility automatically, generate schedules and track loan balances.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Eligibility Control</p>
              <p className="mt-2 text-3xl font-black">2.5 × Savings</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Active Loans"
          value={data.activeLoansCount.toString()}
          subtitle="Loans currently active"
          icon={Landmark}
        />
        <StatCard
          title="Total Principal"
          value={formatCurrency(data.totalPrincipal)}
          subtitle="Total issued loan amount"
          icon={BadgeDollarSign}
        />
        <StatCard
          title="Total Repaid"
          value={formatCurrency(data.totalPaid)}
          subtitle="Repayments received"
          icon={ClipboardCheck}
        />
        <StatCard
          title="Loan Balance"
          value={formatCurrency(data.totalBalance)}
          subtitle="Outstanding loan balance"
          icon={Calculator}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            New Loan
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Create Member Loan
          </h2>

          <div className="mt-5 rounded-3xl border border-sky-200 bg-sky-50 p-4">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-sky-700" />
              <p className="text-sm font-semibold leading-6 text-sky-900">
                The system will automatically block loans higher than 2.5× the member’s savings balance.
              </p>
            </div>
          </div>

          <form action={createLoan} className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Select Member
              </span>
              <select
                name="member_id"
                required
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              >
                <option value="">Choose member</option>
                {data.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.member_no} — {member.full_name} — Eligible:{" "}
                    {formatCurrency(member.eligibleAmount)}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Loan Amount
                </span>
                <input
                  name="principal_amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="0.00"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Repayment Months
                </span>
                <input
                  name="repayment_months"
                  type="number"
                  min="1"
                  required
                  placeholder="12"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Interest Rate %
                </span>
                <input
                  name="interest_rate"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue="0"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Start Date
                </span>
                <input
                  name="start_date"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Notes</span>
              <textarea
                name="notes"
                rows={3}
                placeholder="Loan approval notes"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Plus className="h-5 w-5 text-sky-300" />
              Create Loan
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Loan Ledger
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Loan Records
              </h2>
            </div>

            <form className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search loan..."
                className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
              />
            </form>
          </div>

          {data.loans.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <UserRound className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">No loans yet</h3>
              <p className="mt-2 text-sm text-slate-500">
                Create the first member loan using the form.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.loans.map((loan) => (
                <div
                  key={loan.id}
                  className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-[#061528]">
                          {loan.members?.full_name ?? "Member"}
                        </h3>
                        <StatusBadge status={loan.status} />
                      </div>

                      <p className="mt-1 text-sm font-bold text-sky-700">
                        {loan.members?.member_no ?? "—"} • {loan.loan_no}
                      </p>

                      <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                        <p className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-slate-400" />
                          Start: {formatDate(loan.start_date)}
                        </p>
                        <p className="flex items-center gap-2">
                          <ReceiptText className="h-4 w-4 text-slate-400" />
                          End: {formatDate(loan.expected_end_date)}
                        </p>
                      </div>

                      <p className="mt-3 text-sm text-slate-500">
                        {loan.repayment_months} months • {Number(loan.interest_rate ?? 0)}% interest
                      </p>
                    </div>

                    <div className="grid min-w-[260px] gap-3 sm:grid-cols-3 xl:grid-cols-1">
                      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">Principal</p>
                        <p className="mt-1 text-lg font-black text-[#061528]">
                          {formatCurrency(loan.principal_amount)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">Paid</p>
                        <p className="mt-1 text-lg font-black text-emerald-600">
                          {formatCurrency(loan.paidAmount)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">Balance</p>
                        <p className="mt-1 text-lg font-black text-red-600">
                          {formatCurrency(loan.balance)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                    <ShieldCheck className="h-4 w-4 text-sky-600" />
                    Audit protected loan record
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

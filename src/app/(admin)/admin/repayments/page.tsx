import { revalidatePath } from "next/cache";
import {
  AlertTriangle,
  BadgeDollarSign,
  CalendarDays,
  ClipboardCheck,
  Landmark,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type LoanOption = {
  id: string;
  loan_no: string;
  member_id: string;
  principal_amount: number;
  status: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
};

type RepaymentTotal = {
  loan_id: string;
  amount: number;
};

type RepaymentRow = {
  id: string;
  repayment_no: string;
  loan_id: string;
  member_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  reference_no: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
  } | null;
  loans: {
    loan_no: string;
  } | null;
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

async function getLoanBalance(loanId: string) {
  const supabase = await createClient();

  const [{ data: loan, error: loanError }, { data: repayments, error: repaymentsError }] =
    await Promise.all([
      supabase.from("loans").select("principal_amount").eq("id", loanId).single(),
      supabase.from("loan_repayments").select("amount").eq("loan_id", loanId),
    ]);

  if (loanError) {
    throw new Error(loanError.message);
  }

  if (repaymentsError) {
    throw new Error(repaymentsError.message);
  }

  const totalPaid = (repayments ?? []).reduce(
    (total, row) => total + Number(row.amount ?? 0),
    0,
  );

  return Math.max(Number(loan.principal_amount ?? 0) - totalPaid, 0);
}

async function createLoanRepayment(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const loanId = getText(formData, "loan_id");
  const amount = getNumber(formData, "amount");

  if (!loanId) {
    throw new Error("Please select a loan.");
  }

  if (amount <= 0) {
    throw new Error("Repayment amount must be greater than zero.");
  }

  const { data: loan, error: loanError } = await supabase
    .from("loans")
    .select("id,member_id,principal_amount")
    .eq("id", loanId)
    .single();

  if (loanError) {
    throw new Error(loanError.message);
  }

  const currentBalance = await getLoanBalance(loanId);

  if (amount > currentBalance) {
    throw new Error(
      `Repayment denied. Outstanding loan balance is ${formatCurrency(currentBalance)}.`,
    );
  }

  const repaymentNo = `RPM-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;

  const { data: repayment, error } = await supabase
    .from("loan_repayments")
    .insert({
      repayment_no: repaymentNo,
      loan_id: loanId,
      member_id: loan.member_id,
      amount,
      repayment_date:
        getText(formData, "repayment_date") ?? new Date().toISOString().slice(0, 10),
      description: getText(formData, "description") ?? "Loan repayment",
      reference_no: getText(formData, "reference_no"),
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  await supabase.from("receipts").insert({
    receipt_no: receiptNo,
    receipt_type: "loan_repayment",
    member_id: loan.member_id,
    loan_repayment_id: repayment.id,
    loan_id: loanId,
    amount,
    issued_by: user.id,
    notes: "Auto-generated loan repayment receipt",
  });

  const remainingBalance = currentBalance - amount;

  if (remainingBalance <= 0.009) {
    await supabase.from("loans").update({ status: "completed" }).eq("id", loanId);
  }

  revalidatePath("/admin/repayments");
  revalidatePath("/admin/loans");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function getRepaymentsData(searchParams: { q?: string }) {
  const supabase = await createClient();

  const [loansResult, repaymentTotalsResult, repaymentsResult] = await Promise.all([
    supabase
      .from("loans")
      .select(
        `
        id,
        loan_no,
        member_id,
        principal_amount,
        status,
        members (
          member_no,
          full_name
        )
      `,
      )
      .in("status", ["approved", "active", "defaulted"])
      .order("created_at", { ascending: false }),

    supabase.from("loan_repayments").select("loan_id,amount"),

    supabase
      .from("loan_repayments")
      .select(
        `
        id,
        repayment_no,
        loan_id,
        member_id,
        amount,
        repayment_date,
        description,
        reference_no,
        created_at,
        members (
          member_no,
          full_name
        ),
        loans (
          loan_no
        )
      `,
      )
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const repaymentTotals = (repaymentTotalsResult.data ?? []) as RepaymentTotal[];
  const repaymentsByLoan = new Map<string, number>();

  for (const row of repaymentTotals) {
    const current = repaymentsByLoan.get(row.loan_id) ?? 0;
    repaymentsByLoan.set(row.loan_id, current + Number(row.amount ?? 0));
  }

  type RawLoanOption = Omit<LoanOption, "members"> & {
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

const loans = ((loansResult.data ?? []) as unknown as RawLoanOption[])
    .map((loan) => ({
      ...loan,
      members: Array.isArray(loan.members) ? loan.members[0] ?? null : loan.members,
    }))
    .map((loan) => {
      const paidAmount = repaymentsByLoan.get(loan.id) ?? 0;
      const balance = Math.max(Number(loan.principal_amount ?? 0) - paidAmount, 0);

      return {
        ...loan,
        paidAmount,
        balance,
      };
    })
    .filter((loan) => loan.balance > 0);

  type RawRepaymentRow = Omit<RepaymentRow, "members" | "loans"> & {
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

let repayments = ((repaymentsResult.data ?? []) as unknown as RawRepaymentRow[]).map(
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

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    repayments = repayments.filter((repayment) => {
      return (
        repayment.repayment_no.toLowerCase().includes(q) ||
        repayment.loans?.loan_no.toLowerCase().includes(q) ||
        repayment.members?.full_name.toLowerCase().includes(q) ||
        repayment.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const totalRepaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const outstandingBalance = loans.reduce((total, loan) => total + loan.balance, 0);

  return {
    loans,
    repayments,
    totalRepaid,
    outstandingBalance,
  };
}

function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: string;
  subtitle: string;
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
          <BadgeDollarSign className="h-6 w-6 text-sky-300" />
        </div>
      </div>
    </div>
  );
}

export default async function RepaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getRepaymentsData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <BadgeDollarSign className="h-4 w-4" />
                Loan Repayments
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Repayment Management
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Record member repayments, generate receipts and automatically close loans when fully paid.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Outstanding Balance</p>
              <p className="mt-2 text-3xl font-black">
                {formatCurrency(data.outstandingBalance)}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <StatCard
          title="Total Repaid"
          value={formatCurrency(data.totalRepaid)}
          subtitle="Repayments in current ledger"
        />
        <StatCard
          title="Outstanding Balance"
          value={formatCurrency(data.outstandingBalance)}
          subtitle="Remaining active loan balance"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            New Repayment
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Record Payment
          </h2>

          <div className="mt-5 rounded-3xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <p className="text-sm font-semibold leading-6 text-amber-800">
                The system will block repayments higher than the outstanding loan balance.
              </p>
            </div>
          </div>

          <form action={createLoanRepayment} className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Select Active Loan
              </span>
              <select
                name="loan_id"
                required
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              >
                <option value="">Choose loan</option>
                {data.loans.map((loan) => (
                  <option key={loan.id} value={loan.id}>
                    {loan.loan_no} â€” {loan.members?.full_name ?? "Member"} â€” Balance:{" "}
                    {formatCurrency(loan.balance)}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Repayment Amount
                </span>
                <input
                  name="amount"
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
                  Date
                </span>
                <input
                  name="repayment_date"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Reference No.
              </span>
              <input
                name="reference_no"
                placeholder="Cash / Bank ref / Receipt ref"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Description
              </span>
              <textarea
                name="description"
                rows={3}
                placeholder="Loan repayment details"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Plus className="h-5 w-5 text-sky-300" />
              Save Repayment
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Repayment Ledger
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Payment History
              </h2>
            </div>

            <form className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search repayment..."
                className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
              />
            </form>
          </div>

          {data.repayments.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <UserRound className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">
                No repayments yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Record the first loan repayment using the form.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.repayments.map((repayment) => (
                <div
                  key={repayment.id}
                  className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-[#061528]">
                          {repayment.members?.full_name ?? "Member"}
                        </h3>
                        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
                          Repayment
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-bold text-sky-700">
                        {repayment.members?.member_no ?? "â€”"} â€¢{" "}
                        {repayment.loans?.loan_no ?? "Loan"} â€¢ {repayment.repayment_no}
                      </p>

                      <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                        <p className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-slate-400" />
                          {formatDate(repayment.repayment_date)}
                        </p>
                        <p className="flex items-center gap-2">
                          <ReceiptText className="h-4 w-4 text-slate-400" />
                          {repayment.reference_no ?? "No reference"}
                        </p>
                      </div>

                      <p className="mt-3 text-sm leading-6 text-slate-500">
                        {repayment.description ?? "Loan repayment"}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white p-4 text-right ring-1 ring-slate-200">
                      <p className="text-xs font-bold text-slate-500">Amount</p>
                      <p className="mt-1 text-xl font-black text-emerald-600">
                        +{formatCurrency(repayment.amount)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                    <ShieldCheck className="h-4 w-4 text-sky-600" />
                    Audit protected repayment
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

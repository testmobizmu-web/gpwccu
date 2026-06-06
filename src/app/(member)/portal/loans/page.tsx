import {
  BadgeDollarSign,
  CalendarDays,
  Landmark,
  ReceiptText,
  ShieldCheck,
  UserRound,
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type MemberRecord = {
  id: string;
  member_no: string;
  full_name: string;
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
};

type RepaymentRow = {
  id: string;
  loan_id: string;
  repayment_no: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  reference_no: string | null;
};

type ScheduleRow = {
  id: string;
  loan_id: string;
  installment_no: number;
  due_date: string;
  expected_amount: number;
  paid_amount: number;
  is_paid: boolean;
};

async function getLoansData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id,member_no,full_name")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);

  if (!member) {
    return {
      member: null,
      loans: [],
      repayments: [],
      schedules: [],
      totalPrincipal: 0,
      totalPaid: 0,
      balance: 0,
    };
  }

  const [loansResult, repaymentsResult, schedulesResult] = await Promise.all([
    supabase
      .from("loans")
      .select("id,loan_no,principal_amount,interest_rate,repayment_months,start_date,expected_end_date,status,notes")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false }),

    supabase
      .from("loan_repayments")
      .select("id,loan_id,repayment_no,amount,repayment_date,description,reference_no")
      .eq("member_id", member.id)
      .order("repayment_date", { ascending: false }),

    supabase
      .from("loan_payment_schedules")
      .select("id,loan_id,installment_no,due_date,expected_amount,paid_amount,is_paid")
      .order("due_date", { ascending: true }),
  ]);

  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);
  if (schedulesResult.error) throw new Error(schedulesResult.error.message);

  const loans = (loansResult.data ?? []) as LoanRow[];
  const repayments = (repaymentsResult.data ?? []) as RepaymentRow[];
  const loanIds = new Set(loans.map((loan) => loan.id));

  const schedules = ((schedulesResult.data ?? []) as ScheduleRow[]).filter((schedule) =>
    loanIds.has(schedule.loan_id),
  );

  const totalPrincipal = loans
    .filter((loan) => ["approved", "active", "defaulted"].includes(loan.status))
    .reduce((total, loan) => total + Number(loan.principal_amount ?? 0), 0);

  const totalPaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  return {
    member: member as MemberRecord,
    loans,
    repayments,
    schedules,
    totalPrincipal,
    totalPaid,
    balance: Math.max(totalPrincipal - totalPaid, 0),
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

export default async function MyLoansPage() {
  const data = await getLoansData();

  if (!data?.member) {
    return (
      <div className="rounded-[2rem] border border-amber-200 bg-amber-50 p-8">
        <UserRound className="h-10 w-10 text-amber-700" />
        <h1 className="mt-4 text-2xl font-black text-amber-950">
          Member record not linked
        </h1>
        <p className="mt-2 text-sm font-semibold text-amber-800">
          Please contact the office to link your login with your cooperative member record.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <Landmark className="h-4 w-4" />
                My Loans
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Loan Statement
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                View your loans, repayment history, outstanding balance and payment schedule.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Outstanding Balance</p>
              <p className="mt-2 text-3xl font-black">{formatCurrency(data.balance)}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        <StatCard
          title="Total Principal"
          value={formatCurrency(data.totalPrincipal)}
          subtitle="Total active loan amount"
          icon={Landmark}
        />
        <StatCard
          title="Total Repaid"
          value={formatCurrency(data.totalPaid)}
          subtitle="Repayments received"
          icon={BadgeDollarSign}
        />
        <StatCard
          title="Loan Balance"
          value={formatCurrency(data.balance)}
          subtitle="Outstanding amount"
          icon={WalletCards}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Loan Ledger
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Loan Records
          </h2>

          <div className="mt-6 space-y-4">
            {data.loans.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
                <Landmark className="mx-auto h-12 w-12 text-slate-400" />
                <h3 className="mt-4 text-lg font-black text-[#061528]">
                  No loans recorded
                </h3>
              </div>
            ) : (
              data.loans.map((loan) => {
                const loanPaid = data.repayments
                  .filter((repayment) => repayment.loan_id === loan.id)
                  .reduce((total, repayment) => total + Number(repayment.amount ?? 0), 0);

                const balance = Math.max(Number(loan.principal_amount ?? 0) - loanPaid, 0);

                return (
                  <div
                    key={loan.id}
                    className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-[#061528]">{loan.loan_no}</h3>
                          <StatusBadge status={loan.status} />
                        </div>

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

                      <div className="grid min-w-[230px] gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">Principal</p>
                          <p className="mt-1 font-black text-[#061528]">
                            {formatCurrency(loan.principal_amount)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">Paid</p>
                          <p className="mt-1 font-black text-emerald-600">
                            {formatCurrency(loanPaid)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">Balance</p>
                          <p className="mt-1 font-black text-red-600">
                            {formatCurrency(balance)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                      <ShieldCheck className="h-4 w-4 text-sky-600" />
                      Official cooperative loan record
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
              Repayment History
            </p>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
              Payments
            </h2>

            <div className="mt-6 space-y-3">
              {data.repayments.length === 0 ? (
                <p className="text-sm font-semibold text-slate-500">
                  No repayments yet.
                </p>
              ) : (
                data.repayments.slice(0, 8).map((repayment) => (
                  <div
                    key={repayment.id}
                    className="rounded-2xl bg-slate-50 p-4"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-black text-[#061528]">
                          {repayment.repayment_no}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          {formatDate(repayment.repayment_date)}
                        </p>
                      </div>

                      <p className="font-black text-emerald-600">
                        +{formatCurrency(repayment.amount)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
              Payment Schedule
            </p>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
              Upcoming Installments
            </h2>

            <div className="mt-6 space-y-3">
              {data.schedules.length === 0 ? (
                <p className="text-sm font-semibold text-slate-500">
                  No payment schedule available.
                </p>
              ) : (
                data.schedules.slice(0, 8).map((schedule) => (
                  <div
                    key={schedule.id}
                    className="rounded-2xl bg-slate-50 p-4"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-black text-[#061528]">
                          Installment #{schedule.installment_no}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          Due: {formatDate(schedule.due_date)}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-black text-[#061528]">
                          {formatCurrency(schedule.expected_amount)}
                        </p>
                        <p
                          className={`mt-1 text-xs font-black ${
                            schedule.is_paid ? "text-emerald-600" : "text-amber-600"
                          }`}
                        >
                          {schedule.is_paid ? "Paid" : "Pending"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

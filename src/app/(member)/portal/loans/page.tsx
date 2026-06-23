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
import {
  PageHeader,
  StatCard as UIStatCard,
  DataCard,
  EmptyState,
  StatusBadge,
} from "@/components/ui/primitives";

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

export default async function MyLoansPage() {
  const data = await getLoansData();

  if (!data?.member) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="My Loans" title="Account Not Linked" />
        <EmptyState icon={UserRound} title="Member record not linked" description="Please contact the office to link your login with your member record." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="My Loans"
        title="Loan Statement"
        description="View your loans, repayment history, outstanding balance and payment schedule."
      />

      <section className="grid gap-3 md:grid-cols-3">
        <UIStatCard label="Total Principal" value={formatCurrency(data.totalPrincipal)} icon={Landmark} tone="navy" />
        <UIStatCard label="Total Repaid" value={formatCurrency(data.totalPaid)} icon={BadgeDollarSign} tone="emerald" />
        <UIStatCard label="Loan Balance" value={formatCurrency(data.balance)} icon={WalletCards} tone="amber" />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <DataCard title="Loan Records" subtitle="Your cooperative loans" icon={Landmark}>
          <div className="space-y-3">
            {data.loans.length === 0 ? (
              <EmptyState icon={Landmark} title="No loans recorded" />
            ) : (
              data.loans.map((loan) => {
                const loanPaid = data.repayments
                  .filter((repayment) => repayment.loan_id === loan.id)
                  .reduce((total, repayment) => total + Number(repayment.amount ?? 0), 0);

                const balance = Math.max(Number(loan.principal_amount ?? 0) - loanPaid, 0);

                return (
                  <div
                    key={loan.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-extrabold text-[#061528]">{loan.loan_no}</h3>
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
                          <p className="mt-1 font-extrabold text-[#061528]">
                            {formatCurrency(loan.principal_amount)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">Paid</p>
                          <p className="mt-1 font-extrabold text-emerald-600">
                            {formatCurrency(loanPaid)}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">Balance</p>
                          <p className="mt-1 font-extrabold text-red-600">
                            {formatCurrency(balance)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-extrabold text-[#061528]">
                      <ShieldCheck className="h-4 w-4 text-sky-600" />
                      Official cooperative loan record
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </DataCard>

        <div className="space-y-4">
          <DataCard title="Repayment History" subtitle="Recent payments" icon={BadgeDollarSign}>
            <div className="space-y-2">
              {data.repayments.length === 0 ? (
                <p className="text-sm font-semibold text-slate-500">
                  No repayments yet.
                </p>
              ) : (
                data.repayments.slice(0, 8).map((repayment) => (
                  <div
                    key={repayment.id}
                    className="rounded-lg bg-slate-50 p-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-extrabold text-[#061528]">
                          {repayment.repayment_no}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          {formatDate(repayment.repayment_date)}
                        </p>
                      </div>

                      <p className="font-extrabold text-emerald-600">
                        +{formatCurrency(repayment.amount)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </DataCard>

          <DataCard title="Payment Schedule" subtitle="Upcoming installments" icon={CalendarDays}>
            <div className="space-y-2">
              {data.schedules.length === 0 ? (
                <p className="text-sm font-semibold text-slate-500">
                  No payment schedule available.
                </p>
              ) : (
                data.schedules.slice(0, 8).map((schedule) => (
                  <div
                    key={schedule.id}
                    className="rounded-lg bg-slate-50 p-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-extrabold text-[#061528]">
                          Installment #{schedule.installment_no}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          Due: {formatDate(schedule.due_date)}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="font-extrabold text-[#061528]">
                          {formatCurrency(schedule.expected_amount)}
                        </p>
                        <p
                          className={`mt-1 text-xs font-extrabold ${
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
          </DataCard>
        </div>
      </section>
    </div>
  );
}

import {
  BadgeDollarSign,
  CalendarDays,
  Landmark,
  PiggyBank,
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
  telephone: string | null;
  email: string | null;
  address: string | null;
  beneficiary_name: string | null;
  beneficiary_relationship: string | null;
  joined_at: string | null;
  status: string;
};

type SavingsRow = {
  id: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
  transaction_date: string;
};

type LoanRow = {
  id: string;
  loan_no: string;
  principal_amount: number;
  repayment_months: number;
  start_date: string;
  expected_end_date: string | null;
  status: string;
};

type RepaymentRow = {
  id: string;
  loan_id: string;
  amount: number;
  repayment_date: string;
};

async function getMemberDashboardData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select(
      `
      id,
      member_no,
      full_name,
      telephone,
      email,
      address,
      beneficiary_name,
      beneficiary_relationship,
      joined_at,
      status
    `,
    )
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) {
    throw new Error(memberError.message);
  }

  if (!member) {
    return {
      member: null,
      savingsBalance: 0,
      eligibleLoanAmount: 0,
      activeLoansCount: 0,
      totalLoanPrincipal: 0,
      totalLoanPaid: 0,
      loanBalance: 0,
      recentSavings: [],
      recentLoans: [],
    };
  }

  const [savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("id,type,amount,transaction_date")
      .eq("member_id", member.id)
      .order("transaction_date", { ascending: false })
      .limit(5),

    supabase
      .from("loans")
      .select("id,loan_no,principal_amount,repayment_months,start_date,expected_end_date,status")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("loan_repayments")
      .select("id,loan_id,amount,repayment_date")
      .eq("member_id", member.id),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);

  const savings = (savingsResult.data ?? []) as SavingsRow[];
  const loans = (loansResult.data ?? []) as LoanRow[];
  const repayments = (repaymentsResult.data ?? []) as RepaymentRow[];

  const savingsBalance = savings.reduce((total, item) => {
    const amount = Number(item.amount ?? 0);
    return item.type === "withdrawal" ? total - amount : total + amount;
  }, 0);

  const activeLoans = loans.filter((loan) =>
    ["approved", "active", "defaulted"].includes(loan.status),
  );

  const totalLoanPrincipal = activeLoans.reduce(
    (total, loan) => total + Number(loan.principal_amount ?? 0),
    0,
  );

  const totalLoanPaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  return {
    member: member as MemberRecord,
    savingsBalance,
    eligibleLoanAmount: savingsBalance * 2.5,
    activeLoansCount: activeLoans.length,
    totalLoanPrincipal,
    totalLoanPaid,
    loanBalance: Math.max(totalLoanPrincipal - totalLoanPaid, 0),
    recentSavings: savings,
    recentLoans: loans,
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
  icon: typeof PiggyBank;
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

function NoMemberLinked() {
  return (
    <div className="rounded-[2rem] border border-amber-200 bg-amber-50 p-8">
      <div className="flex gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100">
          <UserRound className="h-6 w-6 text-amber-700" />
        </div>
        <div>
          <h2 className="text-2xl font-black text-amber-950">
            Member account not linked yet
          </h2>
          <p className="mt-3 max-w-2xl text-sm font-semibold leading-6 text-amber-800">
            This login account is active, but it is not linked to a member ledger record.
            Admin must set this user ID as the member profile_id before the member can view savings and loans.
          </p>
        </div>
      </div>
    </div>
  );
}

export default async function MemberDashboardPage() {
  const data = await getMemberDashboardData();

  if (!data?.member) {
    return <NoMemberLinked />;
  }

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <ShieldCheck className="h-4 w-4" />
                Secure Member Dashboard
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Welcome, {data.member.full_name}
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                View your cooperative savings, loan eligibility, active loans and recent account activity.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Member No.</p>
              <p className="mt-2 text-3xl font-black">{data.member.member_no}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Savings Balance"
          value={formatCurrency(data.savingsBalance)}
          subtitle="Current net savings"
          icon={PiggyBank}
        />

        <StatCard
          title="Loan Eligibility"
          value={formatCurrency(data.eligibleLoanAmount)}
          subtitle="Maximum loan = 2.5 × savings"
          icon={BadgeDollarSign}
        />

        <StatCard
          title="Active Loans"
          value={data.activeLoansCount.toString()}
          subtitle="Current active loan records"
          icon={Landmark}
        />

        <StatCard
          title="Loan Balance"
          value={formatCurrency(data.loanBalance)}
          subtitle="Outstanding amount"
          icon={WalletCards}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Member Profile
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            My Details
          </h2>

          <div className="mt-6 space-y-3">
            {[
              ["Full Name", data.member.full_name],
              ["Member No.", data.member.member_no],
              ["Telephone", data.member.telephone ?? "Not provided"],
              ["Email", data.member.email ?? "Not provided"],
              ["Address", data.member.address ?? "Not provided"],
              ["Beneficiary", data.member.beneficiary_name ?? "Not provided"],
              ["Joined", formatDate(data.member.joined_at)],
              ["Status", data.member.status],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 rounded-2xl bg-slate-50 px-4 py-3"
              >
                <p className="text-sm font-bold text-slate-500">{label}</p>
                <p className="text-right text-sm font-black text-[#061528]">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Recent Activity
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Account Overview
          </h2>

          <div className="mt-6 space-y-4">
            <div className="rounded-3xl bg-slate-50 p-4">
              <h3 className="font-black text-[#061528]">Recent Savings</h3>
              <div className="mt-4 space-y-3">
                {data.recentSavings.length === 0 ? (
                  <p className="text-sm font-semibold text-slate-500">
                    No savings transactions yet.
                  </p>
                ) : (
                  data.recentSavings.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-4 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200"
                    >
                      <div>
                        <p className="text-sm font-black capitalize text-[#061528]">
                          {item.type}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                          {formatDate(item.transaction_date)}
                        </p>
                      </div>
                      <p
                        className={`text-sm font-black ${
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

            <div className="rounded-3xl bg-slate-50 p-4">
              <h3 className="font-black text-[#061528]">Recent Loans</h3>
              <div className="mt-4 space-y-3">
                {data.recentLoans.length === 0 ? (
                  <p className="text-sm font-semibold text-slate-500">
                    No loans recorded yet.
                  </p>
                ) : (
                  data.recentLoans.map((loan) => (
                    <div
                      key={loan.id}
                      className="flex items-center justify-between gap-4 rounded-2xl bg-white px-4 py-3 ring-1 ring-slate-200"
                    >
                      <div>
                        <p className="text-sm font-black text-[#061528]">{loan.loan_no}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">
                          {loan.repayment_months} months • {loan.status}
                        </p>
                      </div>
                      <p className="text-sm font-black text-red-600">
                        {formatCurrency(loan.principal_amount)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

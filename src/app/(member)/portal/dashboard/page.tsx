import {
  BadgeDollarSign,
  Landmark,
  PiggyBank,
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

function NoMemberLinked() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Secure Member Dashboard"
        title="Account Not Linked"
        description="Your login is not yet linked to a member record."
      />
      <EmptyState
        icon={UserRound}
        title="No member profile linked"
        description="Please contact the cooperative office to link your login to your member account."
      />
    </div>
  );
}

export default async function MemberDashboardPage() {
  const data = await getMemberDashboardData();

  if (!data?.member) {
    return <NoMemberLinked />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Secure Member Dashboard"
        title={`Welcome, ${data.member.full_name}`}
        description="View your cooperative savings, loan eligibility, active loans and recent activity."
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <UIStatCard label="Savings Balance" value={formatCurrency(data.savingsBalance)} icon={PiggyBank} tone="emerald" />
        <UIStatCard label="Loan Eligibility" value={formatCurrency(data.eligibleLoanAmount)} hint="2.5 × savings" icon={BadgeDollarSign} tone="sky" />
        <UIStatCard label="Active Loans" value={data.activeLoansCount.toString()} icon={Landmark} tone="navy" />
        <UIStatCard label="Loan Balance" value={formatCurrency(data.loanBalance)} icon={WalletCards} tone="amber" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <DataCard title="My Details" subtitle="Your member profile" icon={UserRound}>
          <dl className="space-y-1.5">
            {[
              ["Full Name", data.member.full_name],
              ["Member No.", data.member.member_no],
              ["Telephone", data.member.telephone ?? "Not provided"],
              ["Email", data.member.email ?? "Not provided"],
              ["Address", data.member.address ?? "Not provided"],
              ["Beneficiary", data.member.beneficiary_name ?? "Not provided"],
              ["Joined", formatDate(data.member.joined_at)],
            ].map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-4 rounded-lg bg-slate-50 px-3 py-2">
                <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                <dd className="text-right text-xs font-bold text-[#061528]">{value}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-xs font-semibold text-slate-500">Status</dt>
              <dd><StatusBadge status={data.member.status} /></dd>
            </div>
          </dl>
        </DataCard>

        <DataCard title="Account Overview" subtitle="Recent savings & loans" icon={WalletCards}>
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Recent Savings</p>
              {data.recentSavings.length === 0 ? (
                <EmptyState icon={PiggyBank} title="No savings yet" />
              ) : (
                <div className="space-y-1.5">
                  {data.recentSavings.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                      <div>
                        <p className="text-xs font-bold capitalize text-[#061528]">{item.type}</p>
                        <p className="text-[11px] text-slate-400">{formatDate(item.transaction_date)}</p>
                      </div>
                      <p className={`text-xs font-bold ${item.type === "withdrawal" ? "text-rose-600" : "text-emerald-600"}`}>
                        {item.type === "withdrawal" ? "-" : "+"}{formatCurrency(item.amount)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Recent Loans</p>
              {data.recentLoans.length === 0 ? (
                <EmptyState icon={Landmark} title="No loans yet" />
              ) : (
                <div className="space-y-1.5">
                  {data.recentLoans.map((loan) => (
                    <div key={loan.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2">
                      <div>
                        <p className="text-xs font-bold text-[#061528]">{loan.loan_no}</p>
                        <p className="text-[11px] text-slate-400">{loan.repayment_months} months • {loan.status}</p>
                      </div>
                      <p className="text-xs font-bold text-[#061528]">{formatCurrency(loan.principal_amount)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DataCard>
      </section>
    </div>
  );
}

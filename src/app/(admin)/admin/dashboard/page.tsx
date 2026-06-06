import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  ClipboardList,
  Landmark,
  PiggyBank,
  ReceiptText,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type SavingsTransaction = {
  id: string;
  transaction_no: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
  transaction_date: string;
  description: string | null;
  created_at: string;
  members: {
    full_name: string;
    member_no: string;
  } | null;
};

type LoanRepayment = {
  id: string;
  repayment_no: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  created_at: string;
  members: {
    full_name: string;
    member_no: string;
  } | null;
};

type CashbookEntry = {
  id: string;
  entry_no: string;
  entry_type: "income" | "expense" | "transfer" | "adjustment";
  debit: number;
  credit: number;
  entry_date: string;
  category: string;
  description: string;
  created_at: string;
};

type RecentActivity = {
  id: string;
  type: "Savings" | "Repayment" | "Cash Book";
  title: string;
  subtitle: string;
  amount: number;
  date: string;
  direction: "in" | "out";
};

async function getDashboardData() {
  const supabase = await createClient();

  const [
    membersResult,
    savingsResult,
    activeLoansResult,
    pendingApplicationsResult,
    cashbookResult,
    savingsRecentResult,
    repaymentsRecentResult,
    cashbookRecentResult,
  ] = await Promise.all([
    supabase.from("members").select("id", { count: "exact", head: true }),

    supabase
      .from("savings_transactions")
      .select("type, amount"),

    supabase
      .from("loans")
      .select("id, principal_amount", { count: "exact" })
      .in("status", ["approved", "active", "defaulted"]),

    supabase
      .from("loan_applications")
      .select("id", { count: "exact", head: true })
      .in("status", ["pending", "under_review"]),

    supabase
      .from("cashbook_entries")
      .select("debit, credit"),

    supabase
      .from("savings_transactions")
      .select(`
        id,
        transaction_no,
        type,
        amount,
        transaction_date,
        description,
        created_at,
        members (
          full_name,
          member_no
        )
      `)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("loan_repayments")
      .select(`
        id,
        repayment_no,
        amount,
        repayment_date,
        description,
        created_at,
        members (
          full_name,
          member_no
        )
      `)
      .order("created_at", { ascending: false })
      .limit(5),

    supabase
      .from("cashbook_entries")
      .select(`
        id,
        entry_no,
        entry_type,
        debit,
        credit,
        entry_date,
        category,
        description,
        created_at
      `)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const savingsRows = savingsResult.data ?? [];
  const cashbookRows = cashbookResult.data ?? [];

  const totalSavings = savingsRows.reduce((total, row) => {
    const amount = Number(row.amount ?? 0);

    if (row.type === "withdrawal") {
      return total - amount;
    }

    return total + amount;
  }, 0);

  const activeLoansTotal = (activeLoansResult.data ?? []).reduce((total, row) => {
    return total + Number(row.principal_amount ?? 0);
  }, 0);

  const cashBookBalance = cashbookRows.reduce((total, row) => {
    return total + Number(row.debit ?? 0) - Number(row.credit ?? 0);
  }, 0);

  const savingsRecent: RecentActivity[] =
    (savingsRecentResult.data as SavingsTransaction[] | null)?.map((item) => ({
      id: item.id,
      type: "Savings",
      title:
        item.type === "withdrawal"
          ? "Savings Withdrawal"
          : item.type === "adjustment"
            ? "Savings Adjustment"
            : "Savings Deposit",
      subtitle: `${item.members?.member_no ?? "—"} • ${item.members?.full_name ?? "Member"}`,
      amount: Number(item.amount ?? 0),
      date: item.transaction_date,
      direction: item.type === "withdrawal" ? "out" : "in",
    })) ?? [];

  const repaymentsRecent: RecentActivity[] =
    (repaymentsRecentResult.data as LoanRepayment[] | null)?.map((item) => ({
      id: item.id,
      type: "Repayment",
      title: "Loan Repayment",
      subtitle: `${item.members?.member_no ?? "—"} • ${item.members?.full_name ?? "Member"}`,
      amount: Number(item.amount ?? 0),
      date: item.repayment_date,
      direction: "in",
    })) ?? [];

  const cashbookRecent: RecentActivity[] =
    (cashbookRecentResult.data as CashbookEntry[] | null)?.map((item) => ({
      id: item.id,
      type: "Cash Book",
      title: item.category,
      subtitle: item.description,
      amount: Number(item.debit > 0 ? item.debit : item.credit),
      date: item.entry_date,
      direction: Number(item.debit ?? 0) > 0 ? "in" : "out",
    })) ?? [];

  const recentActivities = [
    ...savingsRecent,
    ...repaymentsRecent,
    ...cashbookRecent,
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  return {
    totalMembers: membersResult.count ?? 0,
    totalSavings,
    activeLoansCount: activeLoansResult.count ?? 0,
    activeLoansTotal,
    pendingApplications: pendingApplicationsResult.count ?? 0,
    cashBookBalance,
    recentActivities,
  };
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "default",
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Users;
  tone?: "default" | "sky" | "green" | "amber";
}) {
  const toneClass = {
    default: "bg-[#061528] text-white",
    sky: "bg-sky-500 text-white",
    green: "bg-emerald-500 text-white",
    amber: "bg-amber-500 text-white",
  }[tone];

  return (
    <div className="group rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] transition hover:-translate-y-1 hover:shadow-[0_24px_70px_rgba(15,23,42,0.12)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold text-slate-500">{title}</p>
          <h3 className="mt-3 text-2xl font-black tracking-tight text-[#061528] sm:text-3xl">
            {value}
          </h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
        </div>

        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-lg ${toneClass}`}>
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </div>
  );
}

function EmptyActivity() {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm">
        <Activity className="h-7 w-7 text-slate-400" />
      </div>
      <h3 className="mt-4 text-lg font-black text-[#061528]">
        No recent transactions yet
      </h3>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        Once savings, repayments, withdrawals or cash book entries are added, they will appear here.
      </p>
    </div>
  );
}

export default async function AdminDashboardPage() {
  const data = await getDashboardData();

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.22)]">
        <div className="relative p-6 text-white sm:p-8 lg:p-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.28),transparent_32%),linear-gradient(135deg,#061528_0%,#0b1f3a_50%,#123b63_100%)]" />
          <div className="absolute inset-0 opacity-20 [background-image:linear-gradient(rgba(255,255,255,.10)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.10)_1px,transparent_1px)] [background-size:34px_34px]" />

          <div className="relative z-10 grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <Landmark className="h-4 w-4" />
                Government Printing Workers’ Co-operative Credit Union
              </div>

              <h1 className="max-w-3xl text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
                Executive Dashboard
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
                Real-time overview of members, savings, active loans, pending applications,
                cash book balance and the latest cooperative transactions.
              </p>
            </div>

            <div className="rounded-[1.7rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-semibold text-sky-100">Loan Eligibility Formula</p>
              <div className="mt-3 flex items-end gap-3">
                <p className="text-4xl font-black">2.5×</p>
                <p className="pb-1 text-sm text-slate-300">member savings balance</p>
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-300">
                The system calculates maximum eligible loan amount automatically from each member’s savings.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Total Members"
          value={data.totalMembers.toString()}
          subtitle="Registered cooperative members"
          icon={Users}
          tone="default"
        />

        <StatCard
          title="Total Savings"
          value={formatCurrency(data.totalSavings)}
          subtitle="Net savings after withdrawals"
          icon={PiggyBank}
          tone="sky"
        />

        <StatCard
          title="Active Loans"
          value={data.activeLoansCount.toString()}
          subtitle={`${formatCurrency(data.activeLoansTotal)} issued principal`}
          icon={Landmark}
          tone="amber"
        />

        <StatCard
          title="Pending Applications"
          value={data.pendingApplications.toString()}
          subtitle="Loan requests awaiting review"
          icon={ClipboardList}
          tone="default"
        />

        <StatCard
          title="Cash Book Balance"
          value={formatCurrency(data.cashBookBalance)}
          subtitle="Debit minus credit entries"
          icon={Banknote}
          tone="green"
        />

        <StatCard
          title="Receipts & Audit"
          value="Secure"
          subtitle="All core actions are recorded"
          icon={ReceiptText}
          tone="sky"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Latest Activity
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Recent Transactions
              </h2>
            </div>

            <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm font-bold text-slate-600">
              Last 8 records
            </div>
          </div>

          {data.recentActivities.length === 0 ? (
            <EmptyActivity />
          ) : (
            <div className="space-y-3">
              {data.recentActivities.map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  className="flex items-center justify-between gap-4 rounded-3xl border border-slate-100 bg-slate-50/80 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        item.direction === "in"
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      {item.direction === "in" ? (
                        <ArrowDownLeft className="h-5 w-5" />
                      ) : (
                        <ArrowUpRight className="h-5 w-5" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-black text-[#061528]">
                          {item.title}
                        </h3>
                        <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-slate-200">
                          {item.type}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-500">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-black ${
                        item.direction === "in" ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {item.direction === "in" ? "+" : "-"}
                      {formatCurrency(item.amount)}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-400">
                      {formatDate(item.date)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Executive Summary
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            System Health
          </h2>

          <div className="mt-6 space-y-4">
            {[
              {
                label: "Member ledger records",
                value: data.totalMembers > 0 ? "Active" : "Waiting for data",
              },
              {
                label: "Savings management",
                value: data.totalSavings > 0 ? "Operational" : "Ready",
              },
              {
                label: "Loan applications",
                value:
                  data.pendingApplications > 0
                    ? `${data.pendingApplications} pending`
                    : "No pending files",
              },
              {
                label: "Audit trail",
                value: "Enabled",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-4 rounded-3xl bg-slate-50 p-4"
              >
                <p className="text-sm font-bold text-slate-600">{item.label}</p>
                <p className="rounded-full bg-white px-3 py-1.5 text-xs font-black text-[#061528] ring-1 ring-slate-200">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-3xl bg-[#061528] p-5 text-white">
            <p className="text-sm font-bold text-sky-200">Next Recommended Action</p>
            <h3 className="mt-2 text-xl font-black">Create the Members module</h3>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              After the dashboard, the next important screen is member registration with
              beneficiary details, savings balance and loan eligibility.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

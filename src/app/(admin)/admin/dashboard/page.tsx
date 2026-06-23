import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  ClipboardList,
  Landmark,
  PiggyBank,
  Plus,
  ReceiptText,
  UploadCloud,
  UserPlus,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  StatCard,
  DataCard,
  EmptyState,
  ActionButton,
} from "@/components/ui/primitives";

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


const quickActions = [
  { href: "/admin/members?new=1", label: "New Member", icon: UserPlus },
  { href: "/admin/savings", label: "Add Savings", icon: PiggyBank },
  { href: "/admin/repayments", label: "Add Repayment", icon: Banknote },
  { href: "/admin/imports", label: "Import Excel", icon: UploadCloud },
];

export default async function AdminDashboardPage() {
  const data = await getDashboardData();

  return (
    <div className="space-y-5">
      {/* Compact navy hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#061528] p-5 text-white sm:p-6">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(56,189,248,0.25),transparent_30%)]" />
        <div className="relative z-10 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-sky-300/20 bg-sky-300/10 px-2.5 py-1 text-[11px] font-bold text-sky-100">
              <Landmark className="h-3.5 w-3.5" />
              Government Printing Workers&rsquo; Co-operative Credit Union
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Executive Dashboard
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Real-time overview of members, savings, loans, applications and cash position.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {quickActions.map((a) => (
              <a
                key={a.href}
                href={a.href}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <a.icon className="h-3.5 w-3.5 text-sky-200" />
                {a.label}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Compact stat grid */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Total Members"
          value={data.totalMembers.toString()}
          icon={Users}
          tone="navy"
        />
        <StatCard
          label="Total Savings"
          value={formatCurrency(data.totalSavings)}
          icon={PiggyBank}
          tone="sky"
        />
        <StatCard
          label="Active Loans"
          value={data.activeLoansCount.toString()}
          hint={`${formatCurrency(data.activeLoansTotal)} principal`}
          icon={Landmark}
          tone="amber"
        />
        <StatCard
          label="Pending Apps"
          value={data.pendingApplications.toString()}
          icon={ClipboardList}
          tone="violet"
        />
        <StatCard
          label="Cash Book"
          value={formatCurrency(data.cashBookBalance)}
          icon={Banknote}
          tone="emerald"
        />
        <StatCard
          label="Receipts"
          value="Secure"
          hint="All actions recorded"
          icon={ReceiptText}
          tone="sky"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.3fr_0.7fr]">
        <DataCard
          title="Recent Transactions"
          subtitle="Latest 8 records across savings, repayments & cash book"
          icon={Activity}
        >
          {data.recentActivities.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No recent transactions yet"
              description="Savings, repayments, withdrawals and cash book entries will appear here."
            />
          ) : (
            <div className="space-y-2">
              {data.recentActivities.map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5 transition hover:border-sky-200 hover:bg-white"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        item.direction === "in"
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {item.direction === "in" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-[#061528]">
                          {item.title}
                        </p>
                        <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500 ring-1 ring-slate-200">
                          {item.type}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">{item.subtitle}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        item.direction === "in" ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {item.direction === "in" ? "+" : "-"}
                      {formatCurrency(item.amount)}
                    </p>
                    <p className="text-[11px] font-medium text-slate-400">
                      {formatDate(item.date)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DataCard>

        <DataCard title="System Health" icon={Banknote}>
          <div className="space-y-2">
            {[
              { label: "Member ledger", value: data.totalMembers > 0 ? "Active" : "Waiting" },
              { label: "Savings management", value: data.totalSavings > 0 ? "Operational" : "Ready" },
              {
                label: "Loan applications",
                value:
                  data.pendingApplications > 0
                    ? `${data.pendingApplications} pending`
                    : "None pending",
              },
              { label: "Audit trail", value: "Enabled" },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2.5"
              >
                <p className="text-xs font-semibold text-slate-600">{item.label}</p>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#061528] ring-1 ring-slate-200">
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3">
            <ActionButton href="/admin/members?new=1" icon={Plus} size="sm" className="w-full">
              Register New Member
            </ActionButton>
          </div>
        </DataCard>
      </section>
    </div>
  );
}

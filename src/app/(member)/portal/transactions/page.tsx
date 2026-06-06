import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  FileText,
  Landmark,
  PiggyBank,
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

type SavingsTransaction = {
  id: string;
  transaction_no: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
  transaction_date: string;
  description: string | null;
  reference_no: string | null;
};

type LoanRow = {
  id: string;
  loan_no: string;
  principal_amount: number;
  start_date: string;
  status: string;
};

type RepaymentRow = {
  id: string;
  repayment_no: string;
  loan_id: string;
  amount: number;
  repayment_date: string;
  description: string | null;
  reference_no: string | null;
  loans: {
    loan_no: string;
  } | null;
};

type TransactionItem = {
  id: string;
  date: string;
  title: string;
  reference: string;
  description: string;
  amount: number;
  direction: "in" | "out";
  category: "Savings" | "Loan" | "Repayment";
};

async function getTransactionsData() {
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
      transactions: [],
      totalIn: 0,
      totalOut: 0,
      netMovement: 0,
    };
  }

  const [savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("id,transaction_no,type,amount,transaction_date,description,reference_no")
      .eq("member_id", member.id)
      .order("transaction_date", { ascending: false }),

    supabase
      .from("loans")
      .select("id,loan_no,principal_amount,start_date,status")
      .eq("member_id", member.id)
      .order("start_date", { ascending: false }),

    supabase
      .from("loan_repayments")
      .select(
        `
        id,
        repayment_no,
        loan_id,
        amount,
        repayment_date,
        description,
        reference_no,
        loans (
          loan_no
        )
      `,
      )
      .eq("member_id", member.id)
      .order("repayment_date", { ascending: false }),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);

  const savings = (savingsResult.data ?? []) as SavingsTransaction[];
  const loans = (loansResult.data ?? []) as LoanRow[];
  type RawRepaymentRow = Omit<RepaymentRow, "loans"> & {
  loans:
    | {
        loan_no: string;
      }
    | {
        loan_no: string;
      }[]
    | null;
};

const repayments = ((repaymentsResult.data ?? []) as unknown as RawRepaymentRow[]).map(
  (repayment) => ({
    ...repayment,
    loans: Array.isArray(repayment.loans)
      ? repayment.loans[0] ?? null
      : repayment.loans,
  }),
);

  const transactions: TransactionItem[] = [
    ...savings.map((item) => ({
      id: item.id,
      date: item.transaction_date,
      title:
        item.type === "withdrawal"
          ? "Savings Withdrawal"
          : item.type === "adjustment"
            ? "Savings Adjustment"
            : "Savings Deposit",
      reference: item.transaction_no,
      description: item.description ?? "Savings transaction",
      amount: Number(item.amount ?? 0),
      direction: item.type === "withdrawal" ? "out" as const : "in" as const,
      category: "Savings" as const,
    })),
    ...loans.map((item) => ({
      id: item.id,
      date: item.start_date,
      title: "Loan Disbursement",
      reference: item.loan_no,
      description: `Loan status: ${item.status}`,
      amount: Number(item.principal_amount ?? 0),
      direction: "out" as const,
      category: "Loan" as const,
    })),
    ...repayments.map((item) => ({
      id: item.id,
      date: item.repayment_date,
      title: "Loan Repayment",
      reference: item.repayment_no,
      description: item.description ?? `Repayment for ${item.loans?.loan_no ?? "loan"}`,
      amount: Number(item.amount ?? 0),
      direction: "in" as const,
      category: "Repayment" as const,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const totalIn = transactions.reduce(
    (total, item) => item.direction === "in" ? total + item.amount : total,
    0,
  );

  const totalOut = transactions.reduce(
    (total, item) => item.direction === "out" ? total + item.amount : total,
    0,
  );

  return {
    member: member as MemberRecord,
    transactions,
    totalIn,
    totalOut,
    netMovement: totalIn - totalOut,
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
  icon: typeof WalletCards;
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

export default async function MyTransactionsPage() {
  const data = await getTransactionsData();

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
                <WalletCards className="h-4 w-4" />
                My Transactions
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Transaction History
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                View your savings, loan and repayment movements in one secure statement.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Member No.</p>
              <p className="mt-2 text-3xl font-black">{data.member.member_no}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-3">
        <StatCard
          title="Total In"
          value={formatCurrency(data.totalIn)}
          subtitle="Savings credits and repayments"
          icon={ArrowDownLeft}
        />
        <StatCard
          title="Total Out"
          value={formatCurrency(data.totalOut)}
          subtitle="Withdrawals and loan disbursements"
          icon={ArrowUpRight}
        />
        <StatCard
          title="Net Movement"
          value={formatCurrency(data.netMovement)}
          subtitle="Total in minus total out"
          icon={WalletCards}
        />
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
        <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
          Complete Ledger
        </p>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
          All Transactions
        </h2>

        <div className="mt-6 space-y-3">
          {data.transactions.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <FileText className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">
                No transactions yet
              </h3>
            </div>
          ) : (
            data.transactions.map((item) => (
              <div
                key={`${item.category}-${item.id}`}
                className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-black text-[#061528]">{item.title}</h3>
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-slate-600 ring-1 ring-slate-200">
                        {item.category}
                      </span>
                    </div>

                    <p className="mt-1 text-sm font-bold text-sky-700">
                      {item.reference}
                    </p>

                    <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                      <p className="flex items-center gap-2">
                        <CalendarDays className="h-4 w-4 text-slate-400" />
                        {formatDate(item.date)}
                      </p>
                      <p className="flex items-center gap-2">
                        <ReceiptText className="h-4 w-4 text-slate-400" />
                        Official record
                      </p>
                    </div>

                    <p className="mt-3 text-sm leading-6 text-slate-500">
                      {item.description}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white p-4 text-right ring-1 ring-slate-200">
                    <p className="text-xs font-bold text-slate-500">Amount</p>
                    <p
                      className={`mt-1 text-xl font-black ${
                        item.direction === "in" ? "text-emerald-600" : "text-red-600"
                      }`}
                    >
                      {item.direction === "in" ? "+" : "-"}
                      {formatCurrency(item.amount)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                  <ShieldCheck className="h-4 w-4 text-sky-600" />
                  Secure member transaction
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

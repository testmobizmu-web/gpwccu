import {
  CalendarDays,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  UserRound,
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
  joined_at: string | null;
};

type StatementItem = {
  id: string;
  date: string;
  type: string;
  reference: string;
  description: string;
  debit: number;
  credit: number;
};

async function getStatementData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id,member_no,full_name,telephone,email,address,beneficiary_name,joined_at")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);

  if (!member) {
    return {
      member: null,
      items: [],
      savingsBalance: 0,
      loanBalance: 0,
      eligibility: 0,
    };
  }

  const [savingsResult, loansResult, repaymentsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("id,transaction_no,type,amount,transaction_date,description")
      .eq("member_id", member.id)
      .order("transaction_date", { ascending: false }),

    supabase
      .from("loans")
      .select("id,loan_no,principal_amount,repayment_months,start_date,status")
      .eq("member_id", member.id)
      .order("start_date", { ascending: false }),

    supabase
      .from("loan_repayments")
      .select("id,repayment_no,loan_id,amount,repayment_date,description")
      .eq("member_id", member.id)
      .order("repayment_date", { ascending: false }),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (loansResult.error) throw new Error(loansResult.error.message);
  if (repaymentsResult.error) throw new Error(repaymentsResult.error.message);

  const savings = savingsResult.data ?? [];
  const loans = loansResult.data ?? [];
  const repayments = repaymentsResult.data ?? [];

  const savingsBalance = savings.reduce((total, item) => {
    const amount = Number(item.amount ?? 0);
    return item.type === "withdrawal" ? total - amount : total + amount;
  }, 0);

  const totalLoanPrincipal = loans
    .filter((loan) => ["approved", "active", "defaulted"].includes(loan.status))
    .reduce((total, loan) => total + Number(loan.principal_amount ?? 0), 0);

  const totalPaid = repayments.reduce(
    (total, repayment) => total + Number(repayment.amount ?? 0),
    0,
  );

  const items: StatementItem[] = [
    ...savings.map((item) => ({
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
    ...loans.map((loan) => ({
      id: loan.id,
      date: loan.start_date,
      type: "Loan Disbursement",
      reference: loan.loan_no,
      description: `${loan.repayment_months} months loan`,
      debit: Number(loan.principal_amount),
      credit: 0,
    })),
    ...repayments.map((repayment) => ({
      id: repayment.id,
      date: repayment.repayment_date,
      type: "Loan Repayment",
      reference: repayment.repayment_no,
      description: repayment.description ?? "Loan repayment",
      debit: 0,
      credit: Number(repayment.amount),
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return {
    member: member as MemberRecord,
    items,
    savingsBalance,
    loanBalance: Math.max(totalLoanPrincipal - totalPaid, 0),
    eligibility: savingsBalance * 2.5,
  };
}

export default async function MyStatementsPage() {
  const data = await getStatementData();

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
                <FileText className="h-4 w-4" />
                My Statements
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Member Statement
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                View your official cooperative account summary and statement history.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <button className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-white ring-1 ring-white/15">
                <Printer className="h-4 w-4 text-sky-300" />
                Print
              </button>
              <button className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-white ring-1 ring-white/15">
                <Download className="h-4 w-4 text-sky-300" />
                Export
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
        <div className="rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5">
          <div className="flex flex-col justify-between gap-5 border-b border-slate-200 pb-5 sm:flex-row">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-sky-600">
                Official Member Statement
              </p>
              <h2 className="mt-2 text-2xl font-black text-[#061528]">
                {data.member.full_name}
              </h2>
              <p className="mt-1 text-sm font-bold text-slate-500">
                {data.member.member_no}
              </p>
            </div>

            <div className="text-left sm:text-right">
              <p className="text-sm font-bold text-slate-500">Generated</p>
              <p className="mt-1 text-lg font-black text-[#061528]">
                {formatDate(new Date())}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <p className="text-xs font-bold text-slate-500">Savings Balance</p>
              <p className="mt-1 text-lg font-black text-emerald-600">
                {formatCurrency(data.savingsBalance)}
              </p>
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <p className="text-xs font-bold text-slate-500">Loan Balance</p>
              <p className="mt-1 text-lg font-black text-red-600">
                {formatCurrency(data.loanBalance)}
              </p>
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <p className="text-xs font-bold text-slate-500">Loan Eligibility</p>
              <p className="mt-1 text-lg font-black text-sky-700">
                {formatCurrency(data.eligibility)}
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {data.items.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <FileText className="mx-auto h-12 w-12 text-slate-400" />
                <h3 className="mt-4 text-lg font-black text-[#061528]">
                  No statement activity
                </h3>
              </div>
            ) : (
              data.items.map((item) => (
                <div
                  key={`${item.type}-${item.id}`}
                  className="rounded-2xl bg-white p-4 ring-1 ring-slate-200"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-black text-[#061528]">{item.type}</p>
                        <span className="rounded-full bg-slate-50 px-3 py-1 text-xs font-bold text-slate-500 ring-1 ring-slate-200">
                          {item.reference}
                        </span>
                      </div>
                      <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-500">
                        <CalendarDays className="h-4 w-4 text-slate-400" />
                        {formatDate(item.date)}
                      </p>
                      <p className="mt-2 text-sm leading-6 text-slate-500">
                        {item.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-right">
                      <div className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-xs font-bold text-slate-500">Debit</p>
                        <p className="mt-1 font-black text-red-600">
                          {item.debit ? formatCurrency(item.debit) : "—"}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-xs font-bold text-slate-500">Credit</p>
                        <p className="mt-1 font-black text-emerald-600">
                          {item.credit ? formatCurrency(item.credit) : "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-5 flex items-center gap-2 rounded-2xl bg-[#061528] px-4 py-3 text-xs font-black text-white">
            <ShieldCheck className="h-4 w-4 text-sky-300" />
            Statement generated from secure cooperative records
          </div>
        </div>
      </section>
    </div>
  );
}

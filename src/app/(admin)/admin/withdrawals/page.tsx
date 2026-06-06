import { revalidatePath } from "next/cache";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  ReceiptText,
  Search,
  ShieldCheck,
  UserRound,
  WalletCards,
} from "lucide-react";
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

type WithdrawalTransaction = {
  id: string;
  transaction_no: string;
  type: "withdrawal";
  amount: number;
  transaction_date: string;
  description: string | null;
  reference_no: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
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

async function createWithdrawal(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const memberId = getText(formData, "member_id");
  const amount = getNumber(formData, "amount");

  if (!memberId) {
    throw new Error("Please select a member.");
  }

  if (amount <= 0) {
    throw new Error("Amount must be greater than zero.");
  }

  const currentBalance = await getMemberSavingsBalance(memberId);

  if (amount > currentBalance) {
    throw new Error(
      `Withdrawal denied. Available balance is ${formatCurrency(currentBalance)}.`,
    );
  }

  const transactionNo = `WDL-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;

  const { data: transaction, error } = await supabase
    .from("savings_transactions")
    .insert({
      member_id: memberId,
      transaction_no: transactionNo,
      type: "withdrawal",
      amount,
      transaction_date:
        getText(formData, "transaction_date") ?? new Date().toISOString().slice(0, 10),
      description: getText(formData, "description") ?? "Savings withdrawal",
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
    receipt_type: "savings_withdrawal",
    member_id: memberId,
    savings_transaction_id: transaction.id,
    amount,
    issued_by: user.id,
    notes: "Auto-generated savings withdrawal receipt",
  });

  revalidatePath("/admin/withdrawals");
  revalidatePath("/admin/savings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function getWithdrawalsData(searchParams: { q?: string }) {
  const supabase = await createClient();

  const [membersResult, withdrawalsResult, savingsResult] = await Promise.all([
    supabase
      .from("members")
      .select("id,member_no,full_name")
      .eq("status", "active")
      .order("full_name", { ascending: true }),

    supabase
      .from("savings_transactions")
      .select(
        `
        id,
        transaction_no,
        type,
        amount,
        transaction_date,
        description,
        reference_no,
        created_at,
        members (
          member_no,
          full_name
        )
      `,
      )
      .eq("type", "withdrawal")
      .order("created_at", { ascending: false })
      .limit(80),

    supabase.from("savings_transactions").select("member_id,type,amount"),
  ]);

  type RawWithdrawalTransaction = Omit<WithdrawalTransaction, "members"> & {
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

let withdrawals = ((withdrawalsResult.data ?? []) as unknown as RawWithdrawalTransaction[]).map(
  (withdrawal) => ({
    ...withdrawal,
    members: Array.isArray(withdrawal.members)
      ? withdrawal.members[0] ?? null
      : withdrawal.members,
  }),
);
  const savingsRows = (savingsResult.data ?? []) as SavingsRow[];

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();
    withdrawals = withdrawals.filter((item) => {
      return (
        item.transaction_no.toLowerCase().includes(q) ||
        item.members?.full_name.toLowerCase().includes(q) ||
        item.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const balanceByMember = new Map<string, number>();

  for (const row of savingsRows) {
    const current = balanceByMember.get(row.member_id) ?? 0;
    const amount = Number(row.amount ?? 0);

    balanceByMember.set(
      row.member_id,
      row.type === "withdrawal" ? current - amount : current + amount,
    );
  }

  const totalWithdrawals = savingsRows.reduce((total, row) => {
    return row.type === "withdrawal" ? total + Number(row.amount ?? 0) : total;
  }, 0);

  const totalAvailableSavings = Array.from(balanceByMember.values()).reduce(
    (total, value) => total + value,
    0,
  );

  const members = ((membersResult.data ?? []) as MemberOption[]).map((member) => ({
    ...member,
    balance: balanceByMember.get(member.id) ?? 0,
  }));

  return {
    members,
    withdrawals,
    totalWithdrawals,
    totalAvailableSavings,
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
          <WalletCards className="h-6 w-6 text-sky-300" />
        </div>
      </div>
    </div>
  );
}

export default async function WithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getWithdrawalsData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <ArrowUpRight className="h-4 w-4" />
                Savings Withdrawals
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Member Withdrawals
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Process member withdrawals securely with automatic balance validation and receipt creation.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Available Savings</p>
              <p className="mt-2 text-3xl font-black">
                {formatCurrency(data.totalAvailableSavings)}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <StatCard
          title="Total Withdrawals"
          value={formatCurrency(data.totalWithdrawals)}
          subtitle="All processed member withdrawals"
        />
        <StatCard
          title="Available Savings"
          value={formatCurrency(data.totalAvailableSavings)}
          subtitle="Total remaining savings balance"
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            New Withdrawal
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Process Withdrawal
          </h2>

          <div className="mt-5 rounded-3xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <p className="text-sm font-semibold leading-6 text-amber-800">
                The system will block withdrawals higher than the member’s available savings balance.
              </p>
            </div>
          </div>

          <form action={createWithdrawal} className="mt-6 space-y-5">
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
                    {member.member_no} — {member.full_name} — Balance:{" "}
                    {formatCurrency(member.balance)}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold text-slate-700">
                  Amount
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
                  name="transaction_date"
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
                placeholder="Cash / Bank ref / Voucher no."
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
                placeholder="Withdrawal details"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <ArrowUpRight className="h-5 w-5 text-sky-300" />
              Save Withdrawal
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Withdrawal Ledger
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Withdrawal History
              </h2>
            </div>

            <form className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search withdrawal..."
                className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
              />
            </form>
          </div>

          {data.withdrawals.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <UserRound className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">
                No withdrawals yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Process the first withdrawal using the form.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.withdrawals.map((withdrawal) => (
                <div
                  key={withdrawal.id}
                  className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-[#061528]">
                          {withdrawal.members?.full_name ?? "Member"}
                        </h3>
                        <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-red-700 ring-1 ring-red-200">
                          Withdrawal
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-bold text-sky-700">
                        {withdrawal.members?.member_no ?? "—"} • {withdrawal.transaction_no}
                      </p>

                      <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                        <p className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 text-slate-400" />
                          {formatDate(withdrawal.transaction_date)}
                        </p>
                        <p className="flex items-center gap-2">
                          <ReceiptText className="h-4 w-4 text-slate-400" />
                          {withdrawal.reference_no ?? "No reference"}
                        </p>
                      </div>

                      <p className="mt-3 text-sm leading-6 text-slate-500">
                        {withdrawal.description ?? "Savings withdrawal"}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-white p-4 text-right ring-1 ring-slate-200">
                      <p className="text-xs font-bold text-slate-500">Amount</p>
                      <p className="mt-1 text-xl font-black text-red-600">
                        -{formatCurrency(withdrawal.amount)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                    <ShieldCheck className="h-4 w-4 text-sky-600" />
                    Audit protected transaction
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

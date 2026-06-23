import { revalidatePath } from "next/cache";
import {
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { unwrapOne } from "@/lib/supabase/relations";
import { ArrowUpRight as _IconArrow, Search as _IconSearch } from "lucide-react";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  Badge,
  Field,
  inputClass,
  buttonClass,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";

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
  type: "deposit" | "withdrawal" | "adjustment";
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

  let withdrawals: WithdrawalTransaction[] = (withdrawalsResult.data ?? []).map((withdrawal) => ({
    ...withdrawal,
    members: unwrapOne(withdrawal.members),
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

export default async function WithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getWithdrawalsData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Savings Withdrawals"
        title="Member Withdrawals"
        description="Process member withdrawals with balance validation and automatic receipt creation."
      />

      <section className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Total Withdrawals" value={formatCurrency(data.totalWithdrawals)} icon={_IconArrow} tone="rose" />
        <StatCard label="Available Savings" value={formatCurrency(data.totalAvailableSavings)} icon={WalletCards} tone="sky" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <DataCard title="Process Withdrawal" subtitle="Validates member balance before recording" icon={_IconArrow}>
          <form action={createWithdrawal} className="space-y-3">
            <Field label="Member" required>
              <select name="member_id" required className={inputClass}>
                <option value="">Choose member</option>
                {data.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.member_no} — {member.full_name} — {formatCurrency(member.balance)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Amount" required>
                <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" className={inputClass} />
              </Field>
              <Field label="Date">
                <input name="transaction_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputClass} />
              </Field>
            </div>
            <Field label="Reference No.">
              <input name="reference_no" placeholder="Cash / Bank ref" className={inputClass} />
            </Field>
            <Field label="Description">
              <textarea name="description" rows={2} placeholder="Withdrawal details" className={inputClass} />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                Process Withdrawal
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard
          title="Withdrawal History"
          subtitle={`${data.withdrawals.length} record(s)`}
          icon={WalletCards}
          action={
            <form className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <_IconSearch className="h-3.5 w-3.5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search..."
                className="w-32 bg-transparent text-xs font-medium outline-none placeholder:text-slate-400 sm:w-40"
              />
            </form>
          }
          bodyClassName="p-0"
        >
          {data.withdrawals.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={WalletCards} title="No withdrawals yet" description="Process the first withdrawal using the form." />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <CompactTable
                  head={
                    <>
                      <Th>Member</Th>
                      <Th>Reference</Th>
                      <Th>Date</Th>
                      <Th align="right">Amount</Th>
                    </>
                  }
                >
                  {data.withdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/60">
                      <Td>
                        <div className="font-bold text-[#061528]">{w.members?.full_name ?? "Member"}</div>
                        <div className="text-xs text-sky-700">{w.members?.member_no ?? "—"} • {w.transaction_no}</div>
                      </Td>
                      <Td className="text-xs text-slate-500">{w.reference_no ?? "—"}</Td>
                      <Td className="text-xs text-slate-500">{formatDate(w.transaction_date)}</Td>
                      <Td align="right" className="font-bold text-rose-600">-{formatCurrency(w.amount)}</Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>
              <MobileCardList className="p-4">
                {data.withdrawals.map((w) => (
                  <MobileRow
                    key={w.id}
                    title={w.members?.full_name ?? "Member"}
                    badge={<Badge tone="rose">Withdrawal</Badge>}
                    rows={[
                      { label: "Member No.", value: w.members?.member_no ?? "—" },
                      { label: "Txn No.", value: w.transaction_no },
                      { label: "Date", value: formatDate(w.transaction_date) },
                      { label: "Amount", value: `-${formatCurrency(w.amount)}` },
                    ]}
                  />
                ))}
              </MobileCardList>
            </>
          )}
        </DataCard>
      </section>
    </div>
  );
}

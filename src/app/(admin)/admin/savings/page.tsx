import { revalidatePath } from "next/cache";
import {
  ArrowDownLeft,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Search,
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { unwrapOne } from "@/lib/supabase/relations";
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

type SavingsTransaction = {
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

async function createSavingsDeposit(formData: FormData) {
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

  const transactionNo = `SVG-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;

  const { data: transaction, error } = await supabase
    .from("savings_transactions")
    .insert({
      member_id: memberId,
      transaction_no: transactionNo,
      type: "deposit",
      amount,
      transaction_date:
        getText(formData, "transaction_date") ?? new Date().toISOString().slice(0, 10),
      description: getText(formData, "description") ?? "Savings deposit",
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
    receipt_type: "savings_deposit",
    member_id: memberId,
    savings_transaction_id: transaction.id,
    amount,
    issued_by: user.id,
    notes: "Auto-generated savings deposit receipt",
  });

  revalidatePath("/admin/savings");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/members");
}

async function getSavingsData(searchParams: { q?: string }) {
  const supabase = await createClient();

  const [membersResult, transactionsResult, savingsResult] = await Promise.all([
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
      .eq("type", "deposit")
      .order("created_at", { ascending: false })
      .limit(80),

    supabase.from("savings_transactions").select("type,amount"),
  ]);

  let transactions: SavingsTransaction[] = (transactionsResult.data ?? []).map((transaction) => ({
    ...transaction,
    members: unwrapOne(transaction.members),
  }));

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();
    transactions = transactions.filter((item) => {
      return (
        item.transaction_no.toLowerCase().includes(q) ||
        item.members?.full_name.toLowerCase().includes(q) ||
        item.members?.member_no.toLowerCase().includes(q)
      );
    });
  }

  const allSavingsRows = savingsResult.data ?? [];

  const totalDeposits = allSavingsRows.reduce((total, row) => {
    if (row.type === "deposit" || row.type === "adjustment") {
      return total + Number(row.amount ?? 0);
    }

    return total;
  }, 0);

  const totalWithdrawals = allSavingsRows.reduce((total, row) => {
    if (row.type === "withdrawal") {
      return total + Number(row.amount ?? 0);
    }

    return total;
  }, 0);

  return {
    members: (membersResult.data ?? []) as MemberOption[],
    transactions,
    totalDeposits,
    totalWithdrawals,
    netSavings: totalDeposits - totalWithdrawals,
  };
}

export default async function SavingsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getSavingsData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Savings Management"
        title="Member Savings Deposits"
        description="Record member savings, auto-generate receipts and keep the cooperative ledger current."
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total Deposits" value={formatCurrency(data.totalDeposits)} icon={ArrowDownLeft} tone="emerald" />
        <StatCard label="Total Withdrawals" value={formatCurrency(data.totalWithdrawals)} icon={ArrowUpRight} tone="rose" />
        <StatCard label="Net Savings" value={formatCurrency(data.netSavings)} icon={WalletCards} tone="sky" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <DataCard title="Add Savings Deposit" subtitle="Records a deposit and issues a receipt" icon={Plus}>
          <form action={createSavingsDeposit} className="space-y-3">
            <Field label="Member" required>
              <select name="member_id" required className={inputClass}>
                <option value="">Choose member</option>
                {data.members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.member_no} — {member.full_name}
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
              <input name="reference_no" placeholder="Cash / Bank ref / Cheque no." className={inputClass} />
            </Field>
            <Field label="Description">
              <textarea name="description" rows={2} placeholder="Savings deposit details" className={inputClass} />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <Plus className="h-4 w-4" />
                Save Deposit
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard
          title="Deposit History"
          subtitle={`${data.transactions.length} record(s)`}
          icon={PiggyBank}
          action={
            <form className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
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
          {data.transactions.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={PiggyBank} title="No savings deposits yet" description="Add the first deposit using the form." />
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
                  {data.transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60">
                      <Td>
                        <div className="font-bold text-[#061528]">{t.members?.full_name ?? "Member"}</div>
                        <div className="text-xs text-sky-700">{t.members?.member_no ?? "—"} • {t.transaction_no}</div>
                      </Td>
                      <Td className="text-xs text-slate-500">{t.reference_no ?? "—"}</Td>
                      <Td className="text-xs text-slate-500">{formatDate(t.transaction_date)}</Td>
                      <Td align="right" className="font-bold text-emerald-600">+{formatCurrency(t.amount)}</Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>
              <MobileCardList className="p-4">
                {data.transactions.map((t) => (
                  <MobileRow
                    key={t.id}
                    title={t.members?.full_name ?? "Member"}
                    badge={<Badge tone="emerald">Deposit</Badge>}
                    rows={[
                      { label: "Member No.", value: t.members?.member_no ?? "—" },
                      { label: "Txn No.", value: t.transaction_no },
                      { label: "Date", value: formatDate(t.transaction_date) },
                      { label: "Amount", value: `+${formatCurrency(t.amount)}` },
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

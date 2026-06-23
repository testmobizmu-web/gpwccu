import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { ArrowDownLeft, ArrowUpRight, Banknote, BookOpenCheck, Plus, Search } from "lucide-react";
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

type CashbookEntryType = "income" | "expense" | "transfer" | "adjustment";

type CashbookEntry = {
  id: string;
  entry_no: string;
  entry_type: CashbookEntryType;
  entry_date: string;
  category: string;
  description: string;
  debit: number;
  credit: number;
  reference_no: string | null;
  created_at: string;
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

async function createCashbookEntry(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const entryType = getText(formData, "entry_type") as CashbookEntryType | null;
  const category = getText(formData, "category");
  const description = getText(formData, "description");
  const amount = getNumber(formData, "amount");

  if (!entryType) {
    throw new Error("Please select entry type.");
  }

  if (!["income", "expense", "transfer", "adjustment"].includes(entryType)) {
    throw new Error("Invalid cash book entry type.");
  }

  if (!category) {
    throw new Error("Category is required.");
  }

  if (!description) {
    throw new Error("Description is required.");
  }

  if (amount <= 0) {
    throw new Error("Amount must be greater than zero.");
  }

  const isDebit = entryType === "income" || entryType === "adjustment";

  const entryNo = `CB-${Date.now()}`;
  const receiptNo = `RCT-${Date.now()}`;

  const { data: entry, error } = await supabase
    .from("cashbook_entries")
    .insert({
      entry_no: entryNo,
      entry_type: entryType,
      entry_date: getText(formData, "entry_date") ?? new Date().toISOString().slice(0, 10),
      category,
      description,
      debit: isDebit ? amount : 0,
      credit: isDebit ? 0 : amount,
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
    receipt_type: "cashbook",
    cashbook_entry_id: entry.id,
    amount,
    issued_by: user.id,
    notes: `Auto-generated cash book receipt for ${entryType}`,
  });

  revalidatePath("/admin/cash-book");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/receipts");
}

async function getCashBookData(searchParams: {
  q?: string;
  type?: string;
}) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("cashbook_entries")
    .select(
      `
      id,
      entry_no,
      entry_type,
      entry_date,
      category,
      description,
      debit,
      credit,
      reference_no,
      created_at
    `,
    )
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    throw new Error(error.message);
  }

  let entries = (data ?? []) as CashbookEntry[];

  if (
    searchParams.type &&
    ["income", "expense", "transfer", "adjustment"].includes(searchParams.type)
  ) {
    entries = entries.filter((entry) => entry.entry_type === searchParams.type);
  }

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    entries = entries.filter((entry) => {
      return (
        entry.entry_no.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.reference_no?.toLowerCase().includes(q)
      );
    });
  }

  const totalDebit = entries.reduce((total, entry) => total + Number(entry.debit ?? 0), 0);
  const totalCredit = entries.reduce((total, entry) => total + Number(entry.credit ?? 0), 0);
  const balance = totalDebit - totalCredit;

  const incomeCount = entries.filter((entry) => entry.entry_type === "income").length;
  const expenseCount = entries.filter((entry) => entry.entry_type === "expense").length;

  return {
    entries,
    totalDebit,
    totalCredit,
    balance,
    incomeCount,
    expenseCount,
  };
}

export default async function CashBookPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getCashBookData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Daily Financial Transactions"
        title="Cash Book"
        description="Record daily income, expenses, transfers and adjustments in an audit-protected ledger."
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Debit" value={formatCurrency(data.totalDebit)} icon={ArrowDownLeft} tone="emerald" />
        <StatCard label="Total Credit" value={formatCurrency(data.totalCredit)} icon={ArrowUpRight} tone="rose" />
        <StatCard label="Cash Balance" value={formatCurrency(data.balance)} icon={Banknote} tone="navy" />
        <StatCard label="Entries" value={data.entries.length.toString()} icon={BookOpenCheck} tone="sky" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <DataCard title="New Cash Book Entry" subtitle="Income, expense, transfer or adjustment" icon={Plus}>
          <form action={createCashbookEntry} className="space-y-3">
            <Field label="Entry Type" required>
              <select name="entry_type" required className={inputClass}>
                <option value="">Choose type</option>
                <option value="income">Income / Cash In</option>
                <option value="expense">Expense / Cash Out</option>
                <option value="transfer">Transfer / Cash Out</option>
                <option value="adjustment">Adjustment / Cash In</option>
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Amount" required>
                <input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" className={inputClass} />
              </Field>
              <Field label="Date">
                <input name="entry_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className={inputClass} />
              </Field>
            </div>
            <Field label="Category">
              <input name="category" placeholder="e.g. Office, Bank, Stationery" className={inputClass} />
            </Field>
            <Field label="Reference No.">
              <input name="reference_no" placeholder="Voucher / Cheque no." className={inputClass} />
            </Field>
            <Field label="Description">
              <textarea name="description" rows={2} placeholder="Entry details" className={inputClass} />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <Plus className="h-4 w-4" />
                Save Entry
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard
          title="Cash Book Ledger"
          subtitle={`${data.entries.length} entr(ies)`}
          icon={BookOpenCheck}
          action={
            <form className="flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input name="q" defaultValue={resolvedSearchParams.q ?? ""} placeholder="Search..." className="w-24 bg-transparent text-xs font-medium outline-none placeholder:text-slate-400 sm:w-32" />
              </div>
              <select name="type" defaultValue={resolvedSearchParams.type ?? ""} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none">
                <option value="">All</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
                <option value="transfer">Transfer</option>
                <option value="adjustment">Adjustment</option>
              </select>
              <button type="submit" className={buttonClass("secondary", "sm")}>Filter</button>
            </form>
          }
          bodyClassName="p-0"
        >
          {data.entries.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={BookOpenCheck} title="No cash book entries" description="Add the first entry using the form." />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <CompactTable
                  head={
                    <>
                      <Th>Entry</Th>
                      <Th>Type</Th>
                      <Th>Date</Th>
                      <Th align="right">Debit</Th>
                      <Th align="right">Credit</Th>
                    </>
                  }
                >
                  {data.entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/60">
                      <Td>
                        <div className="font-bold text-[#061528]">{entry.entry_no}</div>
                        <div className="text-xs text-slate-500">{entry.category || entry.description || "—"}</div>
                      </Td>
                      <Td><Badge tone={entry.entry_type === "income" || entry.entry_type === "adjustment" ? "emerald" : "rose"}>{entry.entry_type}</Badge></Td>
                      <Td className="text-xs text-slate-500">{formatDate(entry.entry_date)}</Td>
                      <Td align="right" className="font-semibold text-emerald-600">{Number(entry.debit) > 0 ? formatCurrency(entry.debit) : "—"}</Td>
                      <Td align="right" className="font-semibold text-rose-600">{Number(entry.credit) > 0 ? formatCurrency(entry.credit) : "—"}</Td>
                    </tr>
                  ))}
                </CompactTable>
              </div>
              <MobileCardList className="p-4">
                {data.entries.map((entry) => (
                  <MobileRow
                    key={entry.id}
                    title={entry.entry_no}
                    badge={<Badge tone={entry.entry_type === "income" || entry.entry_type === "adjustment" ? "emerald" : "rose"}>{entry.entry_type}</Badge>}
                    rows={[
                      { label: "Category", value: entry.category || "—" },
                      { label: "Date", value: formatDate(entry.entry_date) },
                      { label: "Debit", value: Number(entry.debit) > 0 ? formatCurrency(entry.debit) : "—" },
                      { label: "Credit", value: Number(entry.credit) > 0 ? formatCurrency(entry.credit) : "—" },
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

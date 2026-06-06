import { revalidatePath } from "next/cache";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  BookOpenCheck,
  CalendarDays,
  FileText,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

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

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof Banknote;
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

function TypeBadge({ type }: { type: CashbookEntryType }) {
  const style = {
    income: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    expense: "bg-red-50 text-red-700 ring-red-200",
    transfer: "bg-sky-50 text-sky-700 ring-sky-200",
    adjustment: "bg-amber-50 text-amber-700 ring-amber-200",
  }[type];

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${style}`}>
      {type}
    </span>
  );
}

export default async function CashBookPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getCashBookData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <BookOpenCheck className="h-4 w-4" />
                Daily Financial Transactions
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Cash Book
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Record daily income, expenses, transfers and adjustments with a clean audit-protected ledger.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Cash Book Balance</p>
              <p className="mt-2 text-3xl font-black">{formatCurrency(data.balance)}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Debit"
          value={formatCurrency(data.totalDebit)}
          subtitle="Income and positive entries"
          icon={ArrowDownLeft}
        />

        <StatCard
          title="Total Credit"
          value={formatCurrency(data.totalCredit)}
          subtitle="Expenses and outgoing entries"
          icon={ArrowUpRight}
        />

        <StatCard
          title="Cash Balance"
          value={formatCurrency(data.balance)}
          subtitle="Debit minus credit"
          icon={Banknote}
        />

        <StatCard
          title="Entries"
          value={data.entries.length.toString()}
          subtitle={`${data.incomeCount} income • ${data.expenseCount} expenses`}
          icon={FileText}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            New Entry
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Add Cash Book Entry
          </h2>

          <form action={createCashbookEntry} className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Entry Type
              </span>
              <select
                name="entry_type"
                required
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              >
                <option value="">Choose type</option>
                <option value="income">Income / Cash In</option>
                <option value="expense">Expense / Cash Out</option>
                <option value="transfer">Transfer / Cash Out</option>
                <option value="adjustment">Adjustment / Cash In</option>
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
                  Entry Date
                </span>
                <input
                  name="entry_date"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Category
              </span>
              <input
                name="category"
                required
                placeholder="Example: Office expenses, bank deposit, stationery"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Reference No.
              </span>
              <input
                name="reference_no"
                placeholder="Voucher / Bank Ref / Cheque No."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">
                Description
              </span>
              <textarea
                name="description"
                rows={4}
                required
                placeholder="Describe the transaction clearly"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Plus className="h-5 w-5 text-sky-300" />
              Save Cash Book Entry
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Cash Book Ledger
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Daily Entries
              </h2>
            </div>

            <form className="flex flex-col gap-3 sm:flex-row">
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <Search className="h-5 w-5 text-slate-400" />
                <input
                  name="q"
                  defaultValue={resolvedSearchParams.q ?? ""}
                  placeholder="Search entry..."
                  className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
                />
              </div>

              <select
                name="type"
                defaultValue={resolvedSearchParams.type ?? ""}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
              >
                <option value="">All Types</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
                <option value="transfer">Transfer</option>
                <option value="adjustment">Adjustment</option>
              </select>

              <button
                type="submit"
                className="rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black text-white"
              >
                Filter
              </button>
            </form>
          </div>

          {data.entries.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <BookOpenCheck className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">
                No cash book entries yet
              </h3>
              <p className="mt-2 text-sm text-slate-500">
                Add the first daily transaction using the form.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.entries.map((entry) => {
                const isIn = Number(entry.debit ?? 0) > 0;
                const amount = isIn ? Number(entry.debit) : Number(entry.credit);

                return (
                  <div
                    key={entry.id}
                    className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-[#061528]">
                            {entry.category}
                          </h3>
                          <TypeBadge type={entry.entry_type} />
                        </div>

                        <p className="mt-1 text-sm font-bold text-sky-700">
                          {entry.entry_no}
                        </p>

                        <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                          <p className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 text-slate-400" />
                            {formatDate(entry.entry_date)}
                          </p>
                          <p className="flex items-center gap-2">
                            <ReceiptText className="h-4 w-4 text-slate-400" />
                            {entry.reference_no ?? "No reference"}
                          </p>
                        </div>

                        <p className="mt-3 text-sm leading-6 text-slate-500">
                          {entry.description}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-4 text-right ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">
                          {isIn ? "Debit" : "Credit"}
                        </p>
                        <p
                          className={`mt-1 text-xl font-black ${
                            isIn ? "text-emerald-600" : "text-red-600"
                          }`}
                        >
                          {isIn ? "+" : "-"}
                          {formatCurrency(amount)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs font-black text-[#061528]">
                      <ShieldCheck className="h-4 w-4 text-sky-600" />
                      Audit protected cash book entry
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

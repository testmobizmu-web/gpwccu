import {
  Banknote,
  Landmark,
  PiggyBank,
  Printer,
  ReceiptText,
  Search,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";
import { unwrapOne } from "@/lib/supabase/relations";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  buttonClass,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";

type ReceiptType =
  | "savings_deposit"
  | "savings_withdrawal"
  | "loan_disbursement"
  | "loan_repayment"
  | "cashbook";

type ReceiptRow = {
  id: string;
  receipt_no: string;
  receipt_type: ReceiptType;
  amount: number;
  issued_date: string;
  notes: string | null;
  created_at: string;
  members: {
    member_no: string;
    full_name: string;
    telephone: string | null;
    address: string | null;
  } | null;
  savings_transactions: {
    transaction_no: string;
    type: string;
    reference_no: string | null;
    description: string | null;
  } | null;
  loan_repayments: {
    repayment_no: string;
    reference_no: string | null;
    description: string | null;
  } | null;
  loans: {
    loan_no: string;
  } | null;
  cashbook_entries: {
    entry_no: string;
    entry_type: string;
    category: string | null;
    reference_no: string | null;
    description: string | null;
  } | null;
};

function getReceiptLabel(type: ReceiptType) {
  const labels = {
    savings_deposit: "Savings Deposit",
    savings_withdrawal: "Savings Withdrawal",
    loan_disbursement: "Loan Disbursement",
    loan_repayment: "Loan Repayment",
    cashbook: "Cash Book Entry",
  };

  return labels[type];
}

function getReceiptTone(type: ReceiptType) {
  const tones = {
    savings_deposit: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    savings_withdrawal: "bg-red-50 text-red-700 ring-red-200",
    loan_disbursement: "bg-sky-50 text-sky-700 ring-sky-200",
    loan_repayment: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    cashbook: "bg-amber-50 text-amber-700 ring-amber-200",
  };

  return tones[type];
}

function getReference(receipt: ReceiptRow) {
  if (receipt.savings_transactions?.reference_no) {
    return receipt.savings_transactions.reference_no;
  }

  if (receipt.loan_repayments?.reference_no) {
    return receipt.loan_repayments.reference_no;
  }

  if (receipt.cashbook_entries?.reference_no) {
    return receipt.cashbook_entries.reference_no;
  }

  return "—";
}

function getSourceNumber(receipt: ReceiptRow) {
  if (receipt.savings_transactions?.transaction_no) {
    return receipt.savings_transactions.transaction_no;
  }

  if (receipt.loan_repayments?.repayment_no) {
    return receipt.loan_repayments.repayment_no;
  }

  if (receipt.loans?.loan_no) {
    return receipt.loans.loan_no;
  }

  if (receipt.cashbook_entries?.entry_no) {
    return receipt.cashbook_entries.entry_no;
  }

  return "—";
}

async function getReceiptsData(searchParams: {
  q?: string;
  type?: string;
}) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("receipts")
    .select(
      `
      id,
      receipt_no,
      receipt_type,
      amount,
      issued_date,
      notes,
      created_at,
      members (
        member_no,
        full_name,
        telephone,
        address
      ),
      savings_transactions (
        transaction_no,
        type,
        reference_no,
        description
      ),
      loan_repayments (
        repayment_no,
        reference_no,
        description
      ),
      loans (
        loan_no
      ),
      cashbook_entries (
        entry_no,
        entry_type,
        category,
        reference_no,
        description
      )
    `,
    )
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    throw new Error(error.message);
  }

  let receipts = (data ?? []).map((receipt) => ({
    ...receipt,
    members: unwrapOne(receipt.members),
    savings_transactions: unwrapOne(receipt.savings_transactions),
    loan_repayments: unwrapOne(receipt.loan_repayments),
    loans: unwrapOne(receipt.loans),
    cashbook_entries: unwrapOne(receipt.cashbook_entries),
  }));

  if (
    searchParams.type &&
    [
      "savings_deposit",
      "savings_withdrawal",
      "loan_disbursement",
      "loan_repayment",
      "cashbook",
    ].includes(searchParams.type)
  ) {
    receipts = receipts.filter((receipt) => receipt.receipt_type === searchParams.type);
  }

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    receipts = receipts.filter((receipt) => {
      return (
        receipt.receipt_no.toLowerCase().includes(q) ||
        receipt.members?.full_name.toLowerCase().includes(q) ||
        receipt.members?.member_no.toLowerCase().includes(q) ||
        getSourceNumber(receipt).toLowerCase().includes(q) ||
        getReference(receipt).toLowerCase().includes(q)
      );
    });
  }

  const totalReceipts = receipts.length;
  const totalAmount = receipts.reduce(
    (total, receipt) => total + Number(receipt.amount ?? 0),
    0,
  );

  const savingsReceipts = receipts.filter((receipt) =>
    ["savings_deposit", "savings_withdrawal"].includes(receipt.receipt_type),
  ).length;

  const loanReceipts = receipts.filter((receipt) =>
    ["loan_disbursement", "loan_repayment"].includes(receipt.receipt_type),
  ).length;

  return {
    receipts,
    totalReceipts,
    totalAmount,
    savingsReceipts,
    loanReceipts,
  };
}

function ReceiptTypeBadge({ type }: { type: ReceiptType }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-extrabold ring-1 ${getReceiptTone(type)}`}
    >
      {getReceiptLabel(type)}
    </span>
  );
}

export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getReceiptsData(resolvedSearchParams);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Official Receipts"
        title="Receipts"
        description="Receipts auto-generated from savings, withdrawals, loans, repayments and cash book entries."
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Receipts" value={data.totalReceipts.toString()} icon={ReceiptText} tone="navy" />
        <StatCard label="Total Amount" value={formatCurrency(data.totalAmount)} icon={Banknote} tone="emerald" />
        <StatCard label="Savings Receipts" value={data.savingsReceipts.toString()} icon={PiggyBank} tone="sky" />
        <StatCard label="Loan Receipts" value={data.loanReceipts.toString()} icon={Landmark} tone="amber" />
      </section>

      <DataCard
        title="Receipt Register"
        subtitle={`${data.receipts.length} receipt(s)`}
        icon={ReceiptText}
        action={
          <form className="flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input name="q" defaultValue={resolvedSearchParams.q ?? ""} placeholder="Search..." className="w-24 bg-transparent text-xs font-medium outline-none placeholder:text-slate-400 sm:w-32" />
            </div>
            <select name="type" defaultValue={resolvedSearchParams.type ?? ""} className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none">
              <option value="">All Types</option>
              <option value="savings_deposit">Savings Deposit</option>
              <option value="savings_withdrawal">Savings Withdrawal</option>
              <option value="loan_disbursement">Loan Disbursement</option>
              <option value="loan_repayment">Loan Repayment</option>
              <option value="cashbook">Cash Book</option>
            </select>
            <button type="submit" className={buttonClass("secondary", "sm")}>Filter</button>
          </form>
        }
        bodyClassName="p-0"
      >
        {data.receipts.length === 0 ? (
          <div className="p-5">
            <EmptyState icon={ReceiptText} title="No receipts found" description="Receipts are created automatically from financial transactions." />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <CompactTable
                head={
                  <>
                    <Th>Receipt</Th>
                    <Th>Type</Th>
                    <Th>Member</Th>
                    <Th>Date</Th>
                    <Th align="right">Amount</Th>
                    <Th align="right">Print</Th>
                  </>
                }
              >
                {data.receipts.map((receipt) => (
                  <tr key={receipt.id} className="hover:bg-slate-50/60">
                    <Td className="font-bold text-[#061528]">{receipt.receipt_no}</Td>
                    <Td><ReceiptTypeBadge type={receipt.receipt_type} /></Td>
                    <Td>
                      <div className="text-xs font-semibold text-[#061528]">{receipt.members?.full_name ?? "General / Cash Book"}</div>
                      <div className="text-xs text-slate-400">{receipt.members?.member_no ?? "—"}</div>
                    </Td>
                    <Td className="text-xs text-slate-500">{formatDate(receipt.issued_date)}</Td>
                    <Td align="right" className="font-bold text-[#061528]">{formatCurrency(receipt.amount)}</Td>
                    <Td align="right">
                      <a href={`/admin/receipts/${receipt.id}/print`} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </a>
                    </Td>
                  </tr>
                ))}
              </CompactTable>
            </div>
            <MobileCardList className="p-4">
              {data.receipts.map((receipt) => (
                <MobileRow
                  key={receipt.id}
                  href={`/admin/receipts/${receipt.id}/print`}
                  title={receipt.receipt_no}
                  badge={<ReceiptTypeBadge type={receipt.receipt_type} />}
                  rows={[
                    { label: "Member", value: receipt.members?.full_name ?? "General" },
                    { label: "Date", value: formatDate(receipt.issued_date) },
                    { label: "Amount", value: formatCurrency(receipt.amount) },
                    { label: "Action", value: "Tap to print" },
                  ]}
                />
              ))}
            </MobileCardList>
          </>
        )}
      </DataCard>
    </div>
  );
}

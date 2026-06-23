import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { unwrapOne } from "@/lib/supabase/relations";
import { formatCurrency, formatDate, amountToWords } from "@/lib/utils";
import {
  PrintDocument,
  PrintMeta,
  PrintSignatures,
} from "@/components/print/PrintLayout";

const RECEIPT_LABELS: Record<string, string> = {
  savings_deposit: "Savings Deposit",
  savings_withdrawal: "Savings Withdrawal",
  loan_disbursement: "Loan Disbursement",
  loan_repayment: "Loan Repayment",
  cashbook: "Cash Book Entry",
};

export default async function ReceiptPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: receiptRaw } = await supabase
    .from("receipts")
    .select(
      `
      id, receipt_no, receipt_type, amount, issued_date, notes,
      members ( member_no, full_name )
    `,
    )
    .eq("id", id)
    .maybeSingle();

  if (!receiptRaw) notFound();

  const receipt = { ...receiptRaw, members: unwrapOne(receiptRaw.members) };
  const label = RECEIPT_LABELS[receipt.receipt_type] ?? receipt.receipt_type;

  return (
    <PrintDocument title="Official Receipt">
      <PrintMeta
        items={[
          { label: "Receipt No.", value: receipt.receipt_no },
          { label: "Date", value: formatDate(receipt.issued_date) },
          { label: "Receipt Type", value: label },
          { label: "Member No.", value: receipt.members?.member_no ?? "—" },
          { label: "Member Name", value: receipt.members?.full_name ?? "General / Cash Book" },
        ]}
      />

      <div className="print-keep mt-8 rounded-lg border-2 border-[#061528] p-5">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Amount Received
            </p>
            <p className="mt-1 text-3xl font-extrabold text-[#061528]">
              {formatCurrency(receipt.amount)}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>Currency</p>
            <p className="font-bold text-[#061528]">Mauritius Rupees (Rs)</p>
          </div>
        </div>
        <div className="mt-4 border-t border-dashed border-slate-300 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Amount in Words
          </p>
          <p className="mt-1 text-sm font-bold capitalize text-[#061528]">
            {amountToWords(receipt.amount)} Only
          </p>
        </div>
      </div>

      {receipt.notes ? (
        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Description</p>
          <p className="mt-1 text-sm text-slate-700">{receipt.notes}</p>
        </div>
      ) : null}

      <PrintSignatures blocks={["Prepared By", "Authorised Officer", "Member Signature"]} />
    </PrintDocument>
  );
}

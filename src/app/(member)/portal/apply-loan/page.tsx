import { revalidatePath } from "next/cache";
import {
  AlertTriangle,
  BadgeDollarSign,
  Calculator,
  ClipboardList,
  PenLine,
  PiggyBank,
  Send,
  UserRound,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency } from "@/lib/utils";
import {
  PageHeader,
  StatCard as UIStatCard,
  DataCard,
  EmptyState,
  Field,
  inputClass,
  buttonClass,
} from "@/components/ui/primitives";

type MemberRecord = {
  id: string;
  member_no: string;
  full_name: string;
};

type SavingsRow = {
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
};

type ApplicationRow = {
  id: string;
  application_no: string;
  requested_amount: number;
  eligible_amount_at_application: number;
  repayment_months: number;
  purpose: string | null;
  status: string;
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

async function submitLoanApplication(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id")
    .eq("profile_id", user.id)
    .maybeSingle();

  if (memberError) throw new Error(memberError.message);

  if (!member) {
    throw new Error("Your login is not linked to a member record.");
  }

  const requestedAmount = getNumber(formData, "requested_amount");
  const repaymentMonths = Math.trunc(getNumber(formData, "repayment_months"));
  const purpose = getText(formData, "purpose");

  if (requestedAmount <= 0) {
    throw new Error("Requested amount must be greater than zero.");
  }

  if (repaymentMonths <= 0) {
    throw new Error("Repayment months must be greater than zero.");
  }

  if (!purpose) {
    throw new Error("Please enter the purpose of the loan.");
  }

  const { data: savingsRows, error: savingsError } = await supabase
    .from("savings_transactions")
    .select("type,amount")
    .eq("member_id", member.id);

  if (savingsError) throw new Error(savingsError.message);

  const savingsBalance = ((savingsRows ?? []) as SavingsRow[]).reduce((total, item) => {
    const amount = Number(item.amount ?? 0);
    return item.type === "withdrawal" ? total - amount : total + amount;
  }, 0);

  const eligibleAmount = savingsBalance * 2.5;

  const { error } = await supabase.from("loan_applications").insert({
    application_no: `APP-${Date.now()}`,
    member_id: member.id,
    requested_amount: requestedAmount,
    eligible_amount_at_application: eligibleAmount,
    repayment_months: repaymentMonths,
    purpose,
    status: "pending",
  });

  if (error) throw new Error(error.message);

  revalidatePath("/portal/apply-loan");
  revalidatePath("/admin/loan-applications");
  revalidatePath("/admin/dashboard");
}

async function getLoanApplicationData() {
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
      savingsBalance: 0,
      eligibleAmount: 0,
      applications: [],
    };
  }

  const [savingsResult, applicationsResult] = await Promise.all([
    supabase
      .from("savings_transactions")
      .select("type,amount")
      .eq("member_id", member.id),

    supabase
      .from("loan_applications")
      .select("id,application_no,requested_amount,eligible_amount_at_application,repayment_months,purpose,status,created_at")
      .eq("member_id", member.id)
      .order("created_at", { ascending: false }),
  ]);

  if (savingsResult.error) throw new Error(savingsResult.error.message);
  if (applicationsResult.error) throw new Error(applicationsResult.error.message);

  const savingsBalance = ((savingsResult.data ?? []) as SavingsRow[]).reduce(
    (total, item) => {
      const amount = Number(item.amount ?? 0);
      return item.type === "withdrawal" ? total - amount : total + amount;
    },
    0,
  );

  return {
    member: member as MemberRecord,
    savingsBalance,
    eligibleAmount: savingsBalance * 2.5,
    applications: (applicationsResult.data ?? []) as ApplicationRow[],
  };
}

function StatusBadge({ status }: { status: string }) {
  const style =
    status === "approved"
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : status === "rejected"
        ? "bg-red-50 text-red-700 ring-red-200"
        : status === "under_review"
          ? "bg-sky-50 text-sky-700 ring-sky-200"
          : "bg-amber-50 text-amber-700 ring-amber-200";

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-extrabold capitalize ring-1 ${style}`}>
      {status.replace("_", " ")}
    </span>
  );
}

export default async function ApplyLoanPage() {
  const data = await getLoanApplicationData();

  if (!data?.member) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="Apply for Loan" title="Account Not Linked" />
        <EmptyState icon={UserRound} title="Member record not linked" description="Please contact the office to link your login with your member record." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Online Loan Request"
        title="Apply for Loan"
        description="Submit a loan application online for review by the cooperative office."
      />

      <section className="grid gap-3 md:grid-cols-3">
        <UIStatCard label="Savings Balance" value={formatCurrency(data.savingsBalance)} icon={PiggyBank} tone="emerald" />
        <UIStatCard label="Formula" value="2.5 × Savings" icon={Calculator} tone="sky" />
        <UIStatCard label="Eligible Loan" value={formatCurrency(data.eligibleAmount)} icon={BadgeDollarSign} tone="navy" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[0.85fr_1.15fr]">
        <DataCard title="Submit Loan Request" subtitle="Reviewed by the cooperative office" icon={PenLine}>
          <div className="mb-3 flex gap-2 rounded-xl border border-sky-100 bg-sky-50 p-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-sky-600" />
            <p className="text-xs font-medium text-sky-900">
              Your maximum eligible loan is calculated automatically from your current savings.
            </p>
          </div>
          <form action={submitLoanApplication} className="space-y-3">
            <Field label="Requested Amount" required>
              <input name="requested_amount" type="number" step="0.01" min="0.01" required placeholder="0.00" className={inputClass} />
            </Field>
            <Field label="Repayment Months" required>
              <input name="repayment_months" type="number" min="1" required placeholder="12" className={inputClass} />
            </Field>
            <Field label="Purpose of Loan" required>
              <textarea name="purpose" rows={4} required placeholder="Explain why you are applying for this loan" className={inputClass} />
            </Field>
            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <Send className="h-4 w-4" />
                Submit Application
              </button>
            </div>
          </form>
        </DataCard>

        <DataCard title="Application History" subtitle={`${data.applications.length} application(s)`} icon={ClipboardList}>
          <div className="space-y-3">
            {data.applications.length === 0 ? (
              <EmptyState icon={ClipboardList} title="No applications yet" />
            ) : (
              data.applications.map((application) => (
                <div key={application.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[#061528]">{application.application_no}</h3>
                        <StatusBadge status={application.status} />
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-slate-500">{application.purpose ?? "No purpose provided"}</p>
                      <p className="mt-2 text-[11px] font-semibold text-slate-400">
                        {new Date(application.created_at).toLocaleDateString("en-GB")}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white p-3 text-right ring-1 ring-slate-200">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">Requested</p>
                      <p className="text-base font-bold text-[#061528]">{formatCurrency(application.requested_amount)}</p>
                      <p className="text-[11px] text-slate-400">{application.repayment_months} months</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </DataCard>
      </section>
    </div>
  );
}

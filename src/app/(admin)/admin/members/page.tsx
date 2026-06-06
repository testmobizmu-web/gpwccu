import Link from "next/link";
import { revalidatePath } from "next/cache";
import {
  BadgeCheck,
  Calculator,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  Users,
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatCurrency, formatDate } from "@/lib/utils";

type MemberStatus = "active" | "inactive" | "suspended" | "closed";

type MemberRow = {
  id: string;
  member_no: string;
  full_name: string;
  national_id: string | null;
  address: string | null;
  telephone: string | null;
  email: string | null;
  beneficiary_name: string | null;
  beneficiary_relationship: string | null;
  beneficiary_phone: string | null;
  status: MemberStatus;
  joined_at: string | null;
  created_at: string;
};

type SavingsRow = {
  member_id: string;
  type: "deposit" | "withdrawal" | "adjustment";
  amount: number;
};

type LoanRow = {
  member_id: string;
  principal_amount: number;
  id: string;
};

type RepaymentRow = {
  member_id: string;
  amount: number;
};

function getText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function createMember(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const fullName = getText(formData, "full_name");
  const telephone = getText(formData, "telephone");

  if (!fullName) {
    throw new Error("Full name is required.");
  }

  const manualMemberNo = getText(formData, "member_no");
  const generatedMemberNo = `GPWCCU-${Date.now().toString().slice(-6)}`;

  const { error } = await supabase.from("members").insert({
    member_no: manualMemberNo ?? generatedMemberNo,
    full_name: fullName,
    national_id: getText(formData, "national_id"),
    address: getText(formData, "address"),
    telephone,
    email: getText(formData, "email"),
    beneficiary_name: getText(formData, "beneficiary_name"),
    beneficiary_relationship: getText(formData, "beneficiary_relationship"),
    beneficiary_phone: getText(formData, "beneficiary_phone"),
    beneficiary_address: getText(formData, "beneficiary_address"),
    status: "active",
    joined_at: getText(formData, "joined_at") ?? new Date().toISOString().slice(0, 10),
    notes: getText(formData, "notes"),
    created_by: user.id,
    updated_by: user.id,
  });

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/members");
}

async function getMembersPageData(searchParams: {
  q?: string;
  status?: string;
}) {
  const supabase = await createClient();

  let membersQuery = supabase
    .from("members")
    .select(
      `
      id,
      member_no,
      full_name,
      national_id,
      address,
      telephone,
      email,
      beneficiary_name,
      beneficiary_relationship,
      beneficiary_phone,
      status,
      joined_at,
      created_at
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (searchParams.q) {
    const query = searchParams.q.trim();
    membersQuery = membersQuery.or(
      `full_name.ilike.%${query}%,member_no.ilike.%${query}%,telephone.ilike.%${query}%,email.ilike.%${query}%`,
    );
  }

  if (
    searchParams.status &&
    ["active", "inactive", "suspended", "closed"].includes(searchParams.status)
  ) {
    membersQuery = membersQuery.eq("status", searchParams.status);
  }

  const [
    membersResult,
    activeCountResult,
    savingsResult,
    activeLoansResult,
    repaymentsResult,
  ] = await Promise.all([
    membersQuery,

    supabase
      .from("members")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),

    supabase
      .from("savings_transactions")
      .select("member_id,type,amount"),

    supabase
      .from("loans")
      .select("id,member_id,principal_amount")
      .in("status", ["approved", "active", "defaulted"]),

    supabase
      .from("loan_repayments")
      .select("member_id,amount"),
  ]);

  const members = (membersResult.data ?? []) as MemberRow[];
  const savingsRows = (savingsResult.data ?? []) as SavingsRow[];
  const activeLoans = (activeLoansResult.data ?? []) as LoanRow[];
  const repayments = (repaymentsResult.data ?? []) as RepaymentRow[];

  const savingsByMember = new Map<string, number>();
  const activeLoanByMember = new Map<string, number>();
  const repaymentByMember = new Map<string, number>();

  for (const row of savingsRows) {
    const current = savingsByMember.get(row.member_id) ?? 0;
    const amount = Number(row.amount ?? 0);
    savingsByMember.set(
      row.member_id,
      row.type === "withdrawal" ? current - amount : current + amount,
    );
  }

  for (const row of activeLoans) {
    const current = activeLoanByMember.get(row.member_id) ?? 0;
    activeLoanByMember.set(row.member_id, current + Number(row.principal_amount ?? 0));
  }

  for (const row of repayments) {
    const current = repaymentByMember.get(row.member_id) ?? 0;
    repaymentByMember.set(row.member_id, current + Number(row.amount ?? 0));
  }

  const enrichedMembers = members.map((member) => {
    const savingsBalance = savingsByMember.get(member.id) ?? 0;
    const loanPrincipal = activeLoanByMember.get(member.id) ?? 0;
    const repaymentsPaid = repaymentByMember.get(member.id) ?? 0;
    const loanBalance = Math.max(loanPrincipal - repaymentsPaid, 0);

    return {
      ...member,
      savingsBalance,
      eligibleLoanAmount: savingsBalance * 2.5,
      loanBalance,
    };
  });

  const totalSavings = enrichedMembers.reduce(
    (total, member) => total + member.savingsBalance,
    0,
  );

  const totalLoanEligibility = enrichedMembers.reduce(
    (total, member) => total + member.eligibleLoanAmount,
    0,
  );

  const totalLoanBalance = enrichedMembers.reduce(
    (total, member) => total + member.loanBalance,
    0,
  );

  return {
    members: enrichedMembers,
    totalMembers: membersResult.count ?? 0,
    activeMembers: activeCountResult.count ?? 0,
    totalSavings,
    totalLoanEligibility,
    totalLoanBalance,
  };
}

function StatusBadge({ status }: { status: MemberStatus }) {
  const classes = {
    active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    inactive: "bg-slate-50 text-slate-600 ring-slate-200",
    suspended: "bg-amber-50 text-amber-700 ring-amber-200",
    closed: "bg-red-50 text-red-700 ring-red-200",
  };

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${classes[status]}`}
    >
      {status}
    </span>
  );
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
  icon: typeof Users;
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

function Input({
  label,
  name,
  type = "text",
  placeholder,
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-bold text-slate-700">{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
      />
    </label>
  );
}

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getMembersPageData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <Users className="h-4 w-4" />
                Member Ledger Book
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Members Management
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Register members, manage beneficiary details, monitor savings balances,
                loan balances and automatic loan eligibility.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Eligibility Rule</p>
              <p className="mt-2 text-3xl font-black">Maximum Loan = 2.5 × Savings</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Members"
          value={data.totalMembers.toString()}
          subtitle="Members in current view"
          icon={Users}
        />
        <StatCard
          title="Active Members"
          value={data.activeMembers.toString()}
          subtitle="Currently active records"
          icon={BadgeCheck}
        />
        <StatCard
          title="Total Savings"
          value={formatCurrency(data.totalSavings)}
          subtitle="Net member savings"
          icon={WalletCards}
        />
        <StatCard
          title="Loan Eligibility"
          value={formatCurrency(data.totalLoanEligibility)}
          subtitle="Combined 2.5× eligibility"
          icon={Calculator}
        />
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-6">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
              New Member
            </p>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
              Register Member
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Add the member ledger details required for the cooperative record.
            </p>
          </div>

          <form action={createMember} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Member No." name="member_no" placeholder="GPWCCU-001" />
              <Input label="Joined Date" name="joined_at" type="date" />
            </div>

            <Input
              label="Full Name"
              name="full_name"
              placeholder="Member full name"
              required
            />

            <Input label="National ID" name="national_id" placeholder="Optional" />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Telephone" name="telephone" placeholder="+230..." />
              <Input label="Email" name="email" type="email" placeholder="member@email.com" />
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Address</span>
              <textarea
                name="address"
                rows={3}
                placeholder="Member residential address"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <div className="rounded-3xl bg-slate-50 p-4">
              <p className="mb-4 text-sm font-black text-[#061528]">
                Beneficiary Details
              </p>

              <div className="space-y-4">
                <Input
                  label="Beneficiary Name"
                  name="beneficiary_name"
                  placeholder="Beneficiary full name"
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Relationship"
                    name="beneficiary_relationship"
                    placeholder="Spouse / Child / Parent"
                  />
                  <Input
                    label="Beneficiary Phone"
                    name="beneficiary_phone"
                    placeholder="+230..."
                  />
                </div>

                <label className="block">
                  <span className="mb-2 block text-sm font-bold text-slate-700">
                    Beneficiary Address
                  </span>
                  <textarea
                    name="beneficiary_address"
                    rows={2}
                    placeholder="Optional"
                    className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                  />
                </label>
              </div>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-bold text-slate-700">Notes</span>
              <textarea
                name="notes"
                rows={3}
                placeholder="Internal notes"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
            </label>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-5 py-4 text-sm font-black uppercase tracking-[0.16em] text-white shadow-xl shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-[#0b1f3a]"
            >
              <Plus className="h-5 w-5 text-sky-300" />
              Save Member
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
                Member Records
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
                Ledger Directory
              </h2>
            </div>

            <form className="flex flex-col gap-3 sm:flex-row">
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                <Search className="h-5 w-5 text-slate-400" />
                <input
                  name="q"
                  defaultValue={resolvedSearchParams.q ?? ""}
                  placeholder="Search member..."
                  className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
                />
              </div>

              <select
                name="status"
                defaultValue={resolvedSearchParams.status ?? ""}
                className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="closed">Closed</option>
              </select>

              <button
                type="submit"
                className="rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black text-white"
              >
                Filter
              </button>
            </form>
          </div>

          {data.members.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
              <UserRound className="mx-auto h-12 w-12 text-slate-400" />
              <h3 className="mt-4 text-lg font-black text-[#061528]">No members found</h3>
              <p className="mt-2 text-sm text-slate-500">
                Add the first member using the form on the left.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {data.members.map((member) => (
                <div
                  key={member.id}
                  className="rounded-[1.5rem] border border-slate-100 bg-slate-50/70 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-start">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-[#061528]">
                          {member.full_name}
                        </h3>
                        <StatusBadge status={member.status} />
                      </div>

                      <p className="mt-1 text-sm font-bold text-sky-700">
                        {member.member_no}
                      </p>

                      <div className="mt-3 grid gap-2 text-sm text-slate-500 sm:grid-cols-2">
                        <p className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-slate-400" />
                          {member.telephone ?? "No phone"}
                        </p>
                        <p className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-slate-400" />
                          {member.email ?? "No email"}
                        </p>
                        <p className="flex items-center gap-2 sm:col-span-2">
                          <MapPin className="h-4 w-4 text-slate-400" />
                          {member.address ?? "No address"}
                        </p>
                      </div>

                      <div className="mt-4 rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
                          Beneficiary
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#061528]">
                          {member.beneficiary_name ?? "Not provided"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {member.beneficiary_relationship ?? "Relationship not provided"}
                          {member.beneficiary_phone ? ` • ${member.beneficiary_phone}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="grid min-w-[260px] gap-3 sm:grid-cols-3 xl:grid-cols-1">
                      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">Savings Balance</p>
                        <p className="mt-1 text-lg font-black text-emerald-600">
                          {formatCurrency(member.savingsBalance)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">Eligible Loan</p>
                        <p className="mt-1 text-lg font-black text-sky-700">
                          {formatCurrency(member.eligibleLoanAmount)}
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                        <p className="text-xs font-bold text-slate-500">Loan Balance</p>
                        <p className="mt-1 text-lg font-black text-[#061528]">
                          {formatCurrency(member.loanBalance)}
                        </p>
                      </div>
                    </div>
                  </div>
<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
  <p className="text-xs font-semibold text-slate-400">
    Joined: {formatDate(member.joined_at)}
  </p>

  <div className="flex flex-wrap items-center gap-2">
    <div className="flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-black text-[#061528] ring-1 ring-slate-200">
      <ShieldCheck className="h-4 w-4 text-sky-600" />
      Audit protected
    </div>

    <Link
      href={`/admin/members/${member.id}`}
      className="inline-flex items-center justify-center rounded-full bg-[#061528] px-4 py-2 text-xs font-black uppercase tracking-[0.12em] text-white shadow-sm transition hover:bg-[#0b1f3a]"
    >
      View Details
    </Link>
  </div>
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

import Link from "next/link";
import { revalidatePath } from "next/cache";
import {
  BadgeCheck,
  Calculator,
  Eye,
  Search,
  UserPlus,
  Users,
  WalletCards,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin, writeAuditLog } from "@/lib/auth/guards";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  PageHeader,
  StatCard,
  DataCard,
  EmptyState,
  StatusBadge,
  Field,
  inputClass,
  buttonClass,
  CompactTable,
  Th,
  Td,
  MobileCardList,
  MobileRow,
} from "@/components/ui/primitives";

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

  const actor = await requireAdmin();

  const fullName = getText(formData, "full_name");
  if (!fullName) {
    throw new Error("Full name is required.");
  }

  const admin = createAdminClient();

  const manualMemberNo = getText(formData, "member_no");
  const memberNo = manualMemberNo ?? `GPWCCU-${Date.now().toString().slice(-6)}`;
  const email = getText(formData, "email");

  const { data: existingNo } = await admin
    .from("members")
    .select("id")
    .eq("member_no", memberNo)
    .maybeSingle();
  if (existingNo) {
    throw new Error(`Member number "${memberNo}" already exists.`);
  }

  if (email) {
    const { data: existingEmail } = await admin
      .from("members")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existingEmail) {
      throw new Error(`A member with email "${email}" already exists.`);
    }
  }

  let profileId: string | null = null;
  if (email) {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    profileId = profile?.id ?? null;
  }

  const { data: created, error } = await admin
    .from("members")
    .insert({
      profile_id: profileId,
      member_no: memberNo,
      full_name: fullName,
      national_id: getText(formData, "national_id"),
      address: getText(formData, "address"),
      telephone: getText(formData, "telephone"),
      email,
      beneficiary_name: getText(formData, "beneficiary_name"),
      beneficiary_relationship: getText(formData, "beneficiary_relationship"),
      beneficiary_phone: getText(formData, "beneficiary_phone"),
      beneficiary_address: getText(formData, "beneficiary_address"),
      status: (getText(formData, "status") as MemberStatus | null) ?? "active",
      joined_at:
        getText(formData, "joined_at") ?? new Date().toISOString().slice(0, 10),
      notes: getText(formData, "notes"),
      created_by: actor.id,
      updated_by: actor.id,
    })
    .select("id,member_no,full_name")
    .single();

  if (error) {
    throw new Error(error.message);
  }

  await writeAuditLog({
    actorId: actor.id,
    action: "INSERT",
    tableName: "members",
    recordId: created?.id ?? null,
    newData: created,
  });

  revalidatePath("/admin/members");
}

async function getMembersPageData(searchParams: { q?: string; status?: string }) {
  const supabase = await createClient();

  let membersQuery = supabase
    .from("members")
    .select(
      `
      id, member_no, full_name, national_id, address, telephone, email,
      beneficiary_name, beneficiary_relationship, beneficiary_phone,
      status, joined_at, created_at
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
    membersQuery = membersQuery.eq("status", searchParams.status as MemberStatus);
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
    supabase.from("savings_transactions").select("member_id,type,amount"),
    supabase
      .from("loans")
      .select("id,member_id,principal_amount")
      .in("status", ["approved", "active", "defaulted"]),
    supabase.from("loan_repayments").select("member_id,amount"),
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

  const totalSavings = enrichedMembers.reduce((t, m) => t + m.savingsBalance, 0);
  const totalLoanEligibility = enrichedMembers.reduce(
    (t, m) => t + m.eligibleLoanAmount,
    0,
  );

  return {
    members: enrichedMembers,
    totalMembers: membersResult.count ?? 0,
    activeMembers: activeCountResult.count ?? 0,
    totalSavings,
    totalLoanEligibility,
  };
}

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; new?: string }>;
}) {
  const sp = await searchParams;
  const data = await getMembersPageData(sp);
  const showForm = sp.new === "1";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Member Ledger"
        title="Members Management"
        description="Register members, manage beneficiary details and monitor savings, loans and eligibility."
        actions={
          <Link
            href={showForm ? "/admin/members" : "/admin/members?new=1"}
            className={buttonClass("primary", "md")}
          >
            <UserPlus className="h-4 w-4" />
            {showForm ? "Close Form" : "New Member"}
          </Link>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Members" value={data.totalMembers.toString()} icon={Users} tone="navy" />
        <StatCard label="Active Members" value={data.activeMembers.toString()} icon={BadgeCheck} tone="emerald" />
        <StatCard label="Total Savings" value={formatCurrency(data.totalSavings)} icon={WalletCards} tone="sky" />
        <StatCard label="Loan Eligibility" value={formatCurrency(data.totalLoanEligibility)} icon={Calculator} tone="violet" />
      </section>

      {showForm && (
        <DataCard title="Register New Member" subtitle="Only super admins and admins can create members" icon={UserPlus}>
          <form action={createMember} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Member No." hint="Leave blank to auto-generate">
                <input name="member_no" placeholder="GPWCCU-001" className={inputClass} />
              </Field>
              <Field label="Full Name" required>
                <input name="full_name" required placeholder="Member full name" className={inputClass} />
              </Field>
              <Field label="National ID">
                <input name="national_id" placeholder="Optional" className={inputClass} />
              </Field>
              <Field label="Joined Date">
                <input name="joined_at" type="date" className={inputClass} />
              </Field>
              <Field label="Telephone">
                <input name="telephone" placeholder="+230 ..." className={inputClass} />
              </Field>
              <Field label="Email" hint="Links to login profile if it exists">
                <input name="email" type="email" placeholder="member@email.com" className={inputClass} />
              </Field>
              <Field label="Status">
                <select name="status" defaultValue="active" className={inputClass}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="suspended">Suspended</option>
                  <option value="closed">Closed</option>
                </select>
              </Field>
              <Field label="Address">
                <input name="address" placeholder="Residential address" className={inputClass} />
              </Field>
            </div>

            <fieldset className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <legend className="px-1 text-xs font-bold text-[#061528]">Beneficiary Details</legend>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Beneficiary Name">
                  <input name="beneficiary_name" placeholder="Full name" className={inputClass} />
                </Field>
                <Field label="Relationship">
                  <input name="beneficiary_relationship" placeholder="Spouse / Child" className={inputClass} />
                </Field>
                <Field label="Beneficiary Phone">
                  <input name="beneficiary_phone" placeholder="+230 ..." className={inputClass} />
                </Field>
                <Field label="Beneficiary Address">
                  <input name="beneficiary_address" placeholder="Optional" className={inputClass} />
                </Field>
              </div>
            </fieldset>

            <Field label="Notes">
              <textarea name="notes" rows={2} placeholder="Internal notes" className={inputClass} />
            </Field>

            <div className="flex justify-end">
              <button type="submit" className={buttonClass("primary", "md")}>
                <UserPlus className="h-4 w-4" />
                Save Member
              </button>
            </div>
          </form>
        </DataCard>
      )}

      <DataCard
        title="Member Directory"
        subtitle={`${data.members.length} record(s) shown`}
        icon={Users}
        action={
          <form className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                name="q"
                defaultValue={sp.q ?? ""}
                placeholder="Search..."
                className="w-32 bg-transparent text-xs font-medium outline-none placeholder:text-slate-400 sm:w-40"
              />
            </div>
            <select
              name="status"
              defaultValue={sp.status ?? ""}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-600 outline-none"
            >
              <option value="">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
              <option value="closed">Closed</option>
            </select>
            <button type="submit" className={buttonClass("secondary", "sm")}>
              Filter
            </button>
          </form>
        }
        bodyClassName="p-0"
      >
        {data.members.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Users}
              title="No members found"
              description="Add the first member using the New Member button above."
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <CompactTable
                head={
                  <>
                    <Th>Member</Th>
                    <Th>Contact</Th>
                    <Th>Status</Th>
                    <Th align="right">Savings</Th>
                    <Th align="right">Eligible</Th>
                    <Th align="right">Loan Bal.</Th>
                    <Th align="right">Action</Th>
                  </>
                }
              >
                {data.members.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/60">
                    <Td>
                      <div className="font-bold text-[#061528]">{m.full_name}</div>
                      <div className="text-xs font-medium text-sky-700">{m.member_no}</div>
                    </Td>
                    <Td>
                      <div className="text-xs text-slate-600">{m.telephone ?? "—"}</div>
                      <div className="text-xs text-slate-400">{m.email ?? "—"}</div>
                    </Td>
                    <Td><StatusBadge status={m.status} /></Td>
                    <Td align="right" className="font-bold text-emerald-600">
                      {formatCurrency(m.savingsBalance)}
                    </Td>
                    <Td align="right" className="font-semibold text-sky-700">
                      {formatCurrency(m.eligibleLoanAmount)}
                    </Td>
                    <Td align="right" className="font-semibold text-[#061528]">
                      {formatCurrency(m.loanBalance)}
                    </Td>
                    <Td align="right">
                      <Link href={`/admin/members/${m.id}`} className={buttonClass("secondary", "sm")}>
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </Link>
                    </Td>
                  </tr>
                ))}
              </CompactTable>
            </div>

            <MobileCardList className="p-4">
              {data.members.map((m) => (
                <MobileRow
                  key={m.id}
                  href={`/admin/members/${m.id}`}
                  title={m.full_name}
                  badge={<StatusBadge status={m.status} />}
                  rows={[
                    { label: "Member No.", value: m.member_no },
                    { label: "Phone", value: m.telephone ?? "—" },
                    { label: "Savings", value: formatCurrency(m.savingsBalance) },
                    { label: "Loan Bal.", value: formatCurrency(m.loanBalance) },
                    { label: "Eligible", value: formatCurrency(m.eligibleLoanAmount) },
                    { label: "Joined", value: formatDate(m.joined_at) },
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

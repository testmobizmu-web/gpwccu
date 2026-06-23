import {
  BadgeCheck,
  CalendarDays,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import {
  PageHeader,
  StatCard as UIStatCard,
  DataCard,
  EmptyState,
  StatusBadge,
} from "@/components/ui/primitives";

type MemberProfile = {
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
  beneficiary_address: string | null;
  status: string;
  joined_at: string | null;
  created_at: string;
};

async function getProfileData() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member, error } = await supabase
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
      beneficiary_address,
      status,
      joined_at,
      created_at
    `,
    )
    .eq("profile_id", user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return member as MemberProfile | null;
}

function InfoCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string | null | undefined;
  icon: typeof UserRound;
}) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-5">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-slate-200">
          <Icon className="h-5 w-5 text-sky-600" />
        </div>
        <div>
          <p className="text-sm font-bold text-slate-500">{label}</p>
          <p className="mt-1 font-extrabold leading-6 text-[#061528]">
            {value || "Not provided"}
          </p>
        </div>
      </div>
    </div>
  );
}

export default async function MyProfilePage() {
  const member = await getProfileData();

  if (!member) {
    return (
      <div className="space-y-5">
        <PageHeader eyebrow="Member Profile" title="Account Not Linked" />
        <EmptyState
          icon={UserRound}
          title="Member record not linked"
          description="Please contact the office to link your login with your cooperative member record."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Member Profile"
        title={member.full_name}
        description="Your personal cooperative ledger details, beneficiary information and membership status."
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <UIStatCard label="Status" value={<StatusBadge status={member.status} />} icon={BadgeCheck} tone="emerald" />
        <UIStatCard label="Joined" value={formatDate(member.joined_at)} icon={CalendarDays} tone="sky" />
        <UIStatCard label="Member No." value={member.member_no} icon={ShieldCheck} tone="navy" />
        <UIStatCard label="Beneficiary" value={member.beneficiary_name ? "Added" : "Pending"} icon={Users} tone="violet" />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <DataCard title="My Information" subtitle="Personal details" icon={UserRound}>
          <div className="grid gap-3">
            <InfoCard label="Full Name" value={member.full_name} icon={UserRound} />
            <InfoCard label="National ID" value={member.national_id} icon={ShieldCheck} />
            <InfoCard label="Telephone" value={member.telephone} icon={Phone} />
            <InfoCard label="Email" value={member.email} icon={Mail} />
            <InfoCard label="Address" value={member.address} icon={MapPin} />
          </div>
        </DataCard>

        <DataCard title="Beneficiary Record" subtitle="Emergency / beneficiary details" icon={Users}>
          <div className="grid gap-3">
            <InfoCard label="Beneficiary Name" value={member.beneficiary_name} icon={UserRound} />
            <InfoCard label="Relationship" value={member.beneficiary_relationship} icon={Users} />
            <InfoCard label="Beneficiary Phone" value={member.beneficiary_phone} icon={Phone} />
            <InfoCard label="Beneficiary Address" value={member.beneficiary_address} icon={MapPin} />
          </div>
          <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 p-3">
            <p className="text-xs font-medium leading-5 text-sky-900">
              To change your profile or beneficiary details, please contact the GPWCCU office so the record can be verified and updated securely.
            </p>
          </div>
        </DataCard>
      </section>
    </div>
  );
}

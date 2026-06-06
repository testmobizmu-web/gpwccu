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
    <div className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
      <div className="flex items-start gap-4">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-slate-200">
          <Icon className="h-5 w-5 text-sky-600" />
        </div>
        <div>
          <p className="text-sm font-bold text-slate-500">{label}</p>
          <p className="mt-1 font-black leading-6 text-[#061528]">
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
      <div className="rounded-[2rem] border border-amber-200 bg-amber-50 p-8">
        <UserRound className="h-10 w-10 text-amber-700" />
        <h1 className="mt-4 text-2xl font-black text-amber-950">
          Member record not linked
        </h1>
        <p className="mt-2 text-sm font-semibold text-amber-800">
          Please contact the office to link your login with your cooperative member record.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <UserRound className="h-4 w-4" />
                Member Profile
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                {member.full_name}
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                View your personal cooperative ledger details, beneficiary information and membership status.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Member No.</p>
              <p className="mt-2 text-3xl font-black">{member.member_no}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <BadgeCheck className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Status</p>
          <p className="mt-2 text-2xl font-black capitalize text-[#061528]">
            {member.status}
          </p>
        </div>

        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <CalendarDays className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Joined</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {formatDate(member.joined_at)}
          </p>
        </div>

        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <ShieldCheck className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Record</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            Protected
          </p>
        </div>

        <div className="rounded-[1.7rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
          <Users className="h-8 w-8 text-sky-600" />
          <p className="mt-4 text-sm font-bold text-slate-500">Beneficiary</p>
          <p className="mt-2 text-2xl font-black text-[#061528]">
            {member.beneficiary_name ? "Added" : "Pending"}
          </p>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Personal Details
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            My Information
          </h2>

          <div className="mt-6 grid gap-4">
            <InfoCard label="Full Name" value={member.full_name} icon={UserRound} />
            <InfoCard label="National ID" value={member.national_id} icon={ShieldCheck} />
            <InfoCard label="Telephone" value={member.telephone} icon={Phone} />
            <InfoCard label="Email" value={member.email} icon={Mail} />
            <InfoCard label="Address" value={member.address} icon={MapPin} />
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Beneficiary Details
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Emergency / Beneficiary Record
          </h2>

          <div className="mt-6 grid gap-4">
            <InfoCard label="Beneficiary Name" value={member.beneficiary_name} icon={UserRound} />
            <InfoCard
              label="Relationship"
              value={member.beneficiary_relationship}
              icon={Users}
            />
            <InfoCard label="Beneficiary Phone" value={member.beneficiary_phone} icon={Phone} />
            <InfoCard label="Beneficiary Address" value={member.beneficiary_address} icon={MapPin} />
          </div>

          <div className="mt-6 rounded-3xl border border-sky-200 bg-sky-50 p-5">
            <p className="text-sm font-semibold leading-6 text-sky-900">
              To change your profile or beneficiary details, please contact the GPWCCU office so the record can be verified and updated securely.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

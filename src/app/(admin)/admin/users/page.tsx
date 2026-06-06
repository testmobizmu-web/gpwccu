import { revalidatePath } from "next/cache";
import {
  BadgeCheck,
  LockKeyhole,
  Mail,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  UserRound,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

type AppRole = "super_admin" | "admin" | "executive" | "member";

type ProfileRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: AppRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
};

function getText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function updateUserAccess(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Unauthorised request.");
  }

  const { data: currentProfile } = await supabase
    .from("profiles")
    .select("role,is_active")
    .eq("id", user.id)
    .single();

  if (!currentProfile?.is_active || currentProfile.role !== "super_admin") {
    throw new Error("Only Super Admin can update user access.");
  }

  const profileId = getText(formData, "profile_id");
  const role = getText(formData, "role") as AppRole | null;
  const status = getText(formData, "is_active");

  if (!profileId) {
    throw new Error("Profile ID missing.");
  }

  if (!role || !["super_admin", "admin", "executive", "member"].includes(role)) {
    throw new Error("Invalid role selected.");
  }

  const isActive = status === "true";

  const { error } = await supabase
    .from("profiles")
    .update({
      role,
      is_active: isActive,
    })
    .eq("id", profileId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/users");
}

async function getUsersData(searchParams: {
  q?: string;
  role?: string;
  status?: string;
}) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("profiles")
    .select(
      `
      id,
      full_name,
      email,
      phone,
      role,
      is_active,
      last_login_at,
      created_at
    `,
    )
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) {
    throw new Error(error.message);
  }

  let users = (data ?? []) as ProfileRow[];

  if (
    searchParams.role &&
    ["super_admin", "admin", "executive", "member"].includes(searchParams.role)
  ) {
    users = users.filter((user) => user.role === searchParams.role);
  }

  if (searchParams.status === "active") {
    users = users.filter((user) => user.is_active);
  }

  if (searchParams.status === "inactive") {
    users = users.filter((user) => !user.is_active);
  }

  if (searchParams.q) {
    const q = searchParams.q.toLowerCase();

    users = users.filter((user) => {
      return (
        user.full_name.toLowerCase().includes(q) ||
        user.email?.toLowerCase().includes(q) ||
        user.phone?.toLowerCase().includes(q) ||
        user.role.toLowerCase().includes(q)
      );
    });
  }

  const activeCount = users.filter((user) => user.is_active).length;
  const adminCount = users.filter((user) =>
    ["super_admin", "admin", "executive"].includes(user.role),
  ).length;
  const memberCount = users.filter((user) => user.role === "member").length;

  return {
    users,
    totalUsers: users.length,
    activeCount,
    adminCount,
    memberCount,
  };
}

function RoleBadge({ role }: { role: AppRole }) {
  const style = {
    super_admin: "bg-purple-50 text-purple-700 ring-purple-200",
    admin: "bg-sky-50 text-sky-700 ring-sky-200",
    executive: "bg-amber-50 text-amber-700 ring-amber-200",
    member: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  }[role];

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-black capitalize ring-1 ${style}`}>
      {role.replace("_", " ")}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return active ? (
    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700 ring-1 ring-emerald-200">
      Active
    </span>
  ) : (
    <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-black text-red-700 ring-1 ring-red-200">
      Inactive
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

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; status?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const data = await getUsersData(resolvedSearchParams);

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <UserCog className="h-4 w-4" />
                Access Control
              </div>

              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                User Management
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Manage system access, admin roles, executive permissions and member login status.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Security Level</p>
              <p className="mt-2 text-3xl font-black">Role Based</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Users"
          value={data.totalUsers.toString()}
          subtitle="Users in current view"
          icon={Users}
        />

        <StatCard
          title="Active Users"
          value={data.activeCount.toString()}
          subtitle="Allowed to login"
          icon={BadgeCheck}
        />

        <StatCard
          title="Admin Users"
          value={data.adminCount.toString()}
          subtitle="Super admin, admin, executive"
          icon={ShieldCheck}
        />

        <StatCard
          title="Member Users"
          value={data.memberCount.toString()}
          subtitle="Member portal accounts"
          icon={UserRound}
        />
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
              User Directory
            </p>
            <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
              System Access Records
            </h2>
          </div>

          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.4fr_0.8fr_0.8fr_auto]">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Search className="h-5 w-5 text-slate-400" />
              <input
                name="q"
                defaultValue={resolvedSearchParams.q ?? ""}
                placeholder="Search user..."
                className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-slate-400"
              />
            </div>

            <select
              name="role"
              defaultValue={resolvedSearchParams.role ?? ""}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
            >
              <option value="">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="admin">Admin</option>
              <option value="executive">Executive</option>
              <option value="member">Member</option>
            </select>

            <select
              name="status"
              defaultValue={resolvedSearchParams.status ?? ""}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 outline-none"
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <button
              type="submit"
              className="rounded-2xl bg-[#061528] px-5 py-3 text-sm font-black text-white"
            >
              Filter
            </button>
          </form>
        </div>

        <div className="mb-6 rounded-3xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm font-semibold leading-6 text-amber-800">
              Only Super Admin can change user roles or deactivate accounts. Be careful when granting admin access.
            </p>
          </div>
        </div>

        {data.users.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
            <Users className="mx-auto h-12 w-12 text-slate-400" />
            <h3 className="mt-4 text-lg font-black text-[#061528]">
              No users found
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              System users will appear here after accounts are created.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {data.users.map((user) => (
              <div
                key={user.id}
                className="rounded-[1.6rem] border border-slate-200 bg-slate-50 p-4 transition hover:border-sky-200 hover:bg-white hover:shadow-sm"
              >
                <div className="grid gap-5 xl:grid-cols-[1fr_0.95fr] xl:items-start">
                  <div className="flex gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#061528] text-white shadow-lg">
                      <UserRound className="h-6 w-6 text-sky-300" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-[#061528]">
                          {user.full_name}
                        </h3>
                        <RoleBadge role={user.role} />
                        <StatusBadge active={user.is_active} />
                      </div>

                      <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-500">
                        <Mail className="h-4 w-4 text-slate-400" />
                        {user.email ?? "No email"}
                      </p>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">
                            Created
                          </p>
                          <p className="mt-1 font-black text-[#061528]">
                            {formatDate(user.created_at)}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">
                            Last Login
                          </p>
                          <p className="mt-1 font-black text-[#061528]">
                            {user.last_login_at ? formatDate(user.last_login_at) : "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <form
                    action={updateUserAccess}
                    className="rounded-3xl bg-white p-4 ring-1 ring-slate-200"
                  >
                    <input type="hidden" name="profile_id" value={user.id} />

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-2 block text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                          Role
                        </span>
                        <select
                          name="role"
                          defaultValue={user.role}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400"
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="admin">Admin</option>
                          <option value="executive">Executive</option>
                          <option value="member">Member</option>
                        </select>
                      </label>

                      <label className="block">
                        <span className="mb-2 block text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                          Status
                        </span>
                        <select
                          name="is_active"
                          defaultValue={user.is_active ? "true" : "false"}
                          className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400"
                        >
                          <option value="true">Active</option>
                          <option value="false">Inactive</option>
                        </select>
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-white shadow-sm"
                    >
                      <Save className="h-4 w-4 text-sky-300" />
                      Update Access
                    </button>

                    <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-500">
                      <LockKeyhole className="h-4 w-4 text-sky-600" />
                      Role protected access control
                    </div>
                  </form>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

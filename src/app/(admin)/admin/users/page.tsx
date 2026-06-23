import { revalidatePath } from "next/cache";
import {
  BadgeCheck,
  LockKeyhole,
  Mail,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { UploadCloud } from "lucide-react";
import { PageHeader, StatCard as UIStatCard, buttonClass } from "@/components/ui/primitives";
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
    <span className={`rounded-full px-3 py-1 text-xs font-extrabold capitalize ring-1 ${style}`}>
      {role.replace("_", " ")}
    </span>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return active ? (
    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-200">
      Active
    </span>
  ) : (
    <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700 ring-1 ring-red-200">
      Inactive
    </span>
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
    <div className="space-y-5">
      <PageHeader
        eyebrow="Access Control"
        title="User Management"
        description="Manage system access, admin roles, executive permissions and member login status."
        actions={
          <a href="/admin/users/batch-upload" className={buttonClass("primary", "md")}>
            <UploadCloud className="h-4 w-4" />
            Batch Upload
          </a>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <UIStatCard label="Total Users" value={data.totalUsers.toString()} icon={Users} tone="navy" />
        <UIStatCard label="Active Users" value={data.activeCount.toString()} icon={BadgeCheck} tone="emerald" />
        <UIStatCard label="Admin Users" value={data.adminCount.toString()} icon={ShieldCheck} tone="sky" />
        <UIStatCard label="Member Users" value={data.memberCount.toString()} icon={UserRound} tone="violet" />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <h2 className="text-sm font-bold tracking-tight text-[#061528]">System Access Records</h2>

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
              className="rounded-2xl bg-[#061528] px-5 py-3 text-sm font-extrabold text-white"
            >
              Filter
            </button>
          </form>
        </div>

        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex gap-3">
            <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm font-semibold leading-6 text-amber-800">
              Only Super Admin can change user roles or deactivate accounts. Be careful when granting admin access.
            </p>
          </div>
        </div>

        {data.users.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <Users className="mx-auto h-10 w-10 text-slate-400" />
            <h3 className="mt-4 text-lg font-extrabold text-[#061528]">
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
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#061528] text-white shadow-lg">
                      <UserRound className="h-6 w-6 text-sky-300" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold text-[#061528]">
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
                          <p className="mt-1 font-extrabold text-[#061528]">
                            {formatDate(user.created_at)}
                          </p>
                        </div>

                        <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
                          <p className="text-xs font-bold text-slate-500">
                            Last Login
                          </p>
                          <p className="mt-1 font-extrabold text-[#061528]">
                            {user.last_login_at ? formatDate(user.last_login_at) : "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <form
                    action={updateUserAccess}
                    className="rounded-2xl bg-white p-4 ring-1 ring-slate-200"
                  >
                    <input type="hidden" name="profile_id" value={user.id} />

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <span className="mb-2 block text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500">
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
                        <span className="mb-2 block text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500">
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
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#061528] px-4 py-3 text-xs font-extrabold uppercase tracking-[0.12em] text-white shadow-sm"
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

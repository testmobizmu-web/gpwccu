import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AppRole } from "@/types/app";

export type AuthedUser = {
  id: string;
  role: AppRole;
  isActive: boolean;
  fullName: string;
  email: string | null;
};

/**
 * Resolve the current authenticated user together with their profile role.
 * Returns null when unauthenticated or no profile exists.
 */
export async function getAuthedUser(): Promise<AuthedUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role,is_active,full_name,email")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return {
    id: user.id,
    role: profile.role,
    isActive: profile.is_active,
    fullName: profile.full_name,
    email: profile.email,
  };
}

const STAFF_ROLES: AppRole[] = ["super_admin", "admin", "executive"];

/** Throw unless the current user is active staff (super_admin/admin/executive). */
export async function requireStaff(): Promise<AuthedUser> {
  const user = await getAuthedUser();
  if (!user || !user.isActive || !STAFF_ROLES.includes(user.role)) {
    throw new Error("You do not have permission to perform this action.");
  }
  return user;
}

/** Throw unless the current user is an active super_admin. */
export async function requireSuperAdmin(): Promise<AuthedUser> {
  const user = await getAuthedUser();
  if (!user || !user.isActive || user.role !== "super_admin") {
    throw new Error("Only a super administrator can perform this action.");
  }
  return user;
}

/** Throw unless the current user is super_admin or admin. */
export async function requireAdmin(): Promise<AuthedUser> {
  const user = await getAuthedUser();
  if (
    !user ||
    !user.isActive ||
    !(user.role === "super_admin" || user.role === "admin")
  ) {
    throw new Error("Only an administrator can perform this action.");
  }
  return user;
}

/**
 * Write an audit log entry. Uses the service-role client so the insert always
 * succeeds regardless of the caller's RLS context. Never throws — auditing must
 * not break the primary action; failures are logged to the server console.
 */
export async function writeAuditLog(params: {
  actorId: string | null;
  action: "INSERT" | "UPDATE" | "DELETE" | string;
  tableName: string;
  recordId?: string | null;
  oldData?: unknown;
  newData?: unknown;
}): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      actor_id: params.actorId,
      action: params.action,
      table_name: params.tableName,
      record_id: params.recordId ?? null,
      old_data: (params.oldData ?? null) as never,
      new_data: (params.newData ?? null) as never,
    });
  } catch (error) {
    console.error("Failed to write audit log:", error);
  }
}

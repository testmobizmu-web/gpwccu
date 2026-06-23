import { redirect } from "next/navigation";
import { AdminShell } from "@/components/layout/AdminShell";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name,role,is_active")
    .eq("id", user.id)
    .single();

  if (
    !profile?.is_active ||
    !["super_admin", "admin", "executive"].includes(profile.role)
  ) {
    redirect("/portal/dashboard");
  }

  return (
    <AdminShell userName={profile.full_name} userRole={profile.role}>
      {children}
    </AdminShell>
  );
}

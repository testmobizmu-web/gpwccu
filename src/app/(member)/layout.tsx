import { redirect } from "next/navigation";
import { MemberShell } from "@/components/layout/MemberShell";
import { createClient } from "@/lib/supabase/server";

export default async function MemberLayout({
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

  if (!profile?.is_active) {
    redirect("/login");
  }

  return <MemberShell userName={profile.full_name}>{children}</MemberShell>;
}

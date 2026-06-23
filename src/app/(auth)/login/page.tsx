import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role,is_active")
      .eq("id", user.id)
      .single();

    if (
      profile?.is_active &&
      ["super_admin", "admin", "executive"].includes(profile.role)
    ) {
      redirect("/admin/dashboard");
    }

    if (profile?.is_active) {
      redirect("/portal/dashboard");
    }
  }

  return <LoginForm />;
}

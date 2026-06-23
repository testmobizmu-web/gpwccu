"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type LogoutButtonProps = {
  variant?: "dark" | "light";
};

export default function LogoutButton({ variant = "dark" }: LogoutButtonProps) {
  const router = useRouter();

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const className =
    variant === "light"
      ? "inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-200"
      : "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-black text-[#061528] shadow-sm transition hover:bg-sky-50";

  return (
    <button type="button" onClick={handleLogout} className={className}>
      <LogOut className="h-4 w-4" />
      Logout
    </button>
  );
}

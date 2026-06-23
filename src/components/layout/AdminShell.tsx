import type { ReactNode } from "react";
import { AdminNav } from "./AdminNav";
import LogoutButton from "@/components/ui/LogoutButton";

type AdminShellProps = {
  children: ReactNode;
  userName: string | null;
  userRole: string | null;
};

export function AdminShell({ children, userName, userRole }: AdminShellProps) {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-950">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-white/10 bg-[#061528] text-white shadow-2xl lg:flex">
        <div className="border-b border-white/10 px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-sm font-black text-[#061528] shadow-sm">
              GP
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black tracking-tight">GPWCCU</p>
              <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-sky-200">
                Admin Console
              </p>
            </div>
          </div>
        </div>

        <AdminNav />

        <div className="border-t border-white/10 p-3">
          <div className="mb-2.5 rounded-xl bg-white/5 px-3 py-2.5 ring-1 ring-white/10">
            <p className="truncate text-xs font-black text-white">{userName || "Administrator"}</p>
            <p className="mt-0.5 truncate text-[10px] font-bold uppercase tracking-[0.16em] text-sky-200">
              {userRole || "admin"}
            </p>
          </div>
          <LogoutButton />
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur lg:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-black text-[#061528]">GPWCCU Management System</p>
              <p className="hidden text-xs font-semibold text-slate-500 sm:block">
                Savings, loans, members, reports and cooperative operations.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden rounded-xl bg-slate-50 px-3 py-2 text-right ring-1 ring-slate-200 sm:block">
                <p className="max-w-[180px] truncate text-xs font-black text-slate-800">
                  {userName || "Administrator"}
                </p>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  {userRole || "admin"}
                </p>
              </div>
              <LogoutButton variant="light" />
            </div>
          </div>

          <div className="mt-2 lg:hidden">
            <AdminNav variant="mobile" />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1500px] px-3 py-4 sm:px-4 lg:px-6 lg:py-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export default AdminShell;

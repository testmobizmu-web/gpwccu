import Link from "next/link";
import {
  Activity,
  BadgeDollarSign,
  Banknote,
  BookOpenCheck,
  Building2,
  ClipboardList,
  FileBarChart,
  Gauge,
  Landmark,
  PiggyBank,
  ReceiptText,
  Settings,
  ShieldCheck,
  Users,
  UploadCloud,
  WalletCards,
} from "lucide-react";
import { LogoutButton } from "@/components/ui/LogoutButton";

const adminNav = [
  { href: "/admin/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/admin/members", label: "Members", icon: Users },
  { href: "/admin/savings", label: "Savings", icon: PiggyBank },
  { href: "/admin/withdrawals", label: "Withdrawals", icon: WalletCards },
  { href: "/admin/loans", label: "Loans", icon: Landmark },
  { href: "/admin/repayments", label: "Repayments", icon: BadgeDollarSign },
  { href: "/admin/loan-applications", label: "Applications", icon: ClipboardList },
  { href: "/admin/cash-book", label: "Cash Book", icon: BookOpenCheck },
  { href: "/admin/reports", label: "Reports", icon: FileBarChart },
  { href: "/admin/receipts", label: "Receipts", icon: ReceiptText },
  { href: "/admin/audit-trail", label: "Audit Trail", icon: Activity },
  { href: "/admin/settings", label: "Settings", icon: Settings },
  { href: "/admin/users", label: "Users", icon: ShieldCheck },
  { href: "/admin/imports", label: "Imports", icon: UploadCloud },
];

type AdminShellProps = {
  children: React.ReactNode;
  userName?: string;
  userRole?: string;
};

export function AdminShell({
  children,
  userName = "Administrator",
  userRole = "Admin",
}: AdminShellProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <aside className="fixed left-0 top-0 z-40 hidden h-screen w-80 border-r border-white/10 bg-[#061528] text-white shadow-2xl lg:block">
        <div className="flex h-full flex-col">
          <div className="border-b border-white/10 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-400/15 ring-1 ring-sky-300/20">
                <Building2 className="h-6 w-6 text-sky-300" />
              </div>
              <div>
                <p className="text-sm font-semibold text-sky-200">GPWCCU</p>
                <h1 className="text-lg font-bold leading-tight">Cooperative System</h1>
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-4">
            {adminNav.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-sky-200 transition group-hover:bg-sky-400/15">
                    <Icon className="h-4 w-4" />
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-white/10 p-5">
            <div className="mb-4 rounded-3xl bg-white/8 p-4 ring-1 ring-white/10">
              <p className="text-sm font-bold">{userName}</p>
              <p className="mt-1 text-xs uppercase tracking-[0.22em] text-sky-200">
                {userRole}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </aside>

      <div className="lg:pl-80">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 px-4 py-4 shadow-sm backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.24em] text-sky-600">
                Government Cooperative Portal
              </p>
              <h2 className="mt-1 text-xl font-black tracking-tight text-[#061528] sm:text-2xl">
                Executive Admin Portal
              </h2>
            </div>

            <div className="hidden items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:flex">
              <Banknote className="h-5 w-5 text-sky-600" />
              <div>
                <p className="text-xs text-slate-500">System Status</p>
                <p className="text-sm font-bold text-emerald-600">Secure</p>
              </div>
            </div>
          </div>

          <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {adminNav.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-black text-[#061528]"
                >
                  <Icon className="h-4 w-4 text-sky-600" />
                  {item.label}
                </Link>
              );
            })}
            <div className="shrink-0">
              <LogoutButton />
            </div>
          </nav>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

import Link from "next/link";
import {
  BadgeDollarSign,
  FileText,
  Gauge,
  Headphones,
  Landmark,
  PenLine,
  PiggyBank,
  UserRound,
  WalletCards,
} from "lucide-react";
import { LogoutButton } from "@/components/ui/LogoutButton";

const memberNav = [
  { href: "/portal/dashboard", label: "Dashboard", icon: Gauge },
  { href: "/portal/profile", label: "My Profile", icon: UserRound },
  { href: "/portal/savings", label: "My Savings", icon: PiggyBank },
  { href: "/portal/loans", label: "My Loans", icon: Landmark },
  { href: "/portal/transactions", label: "Transactions", icon: WalletCards },
  { href: "/portal/statements", label: "Statements", icon: FileText },
  { href: "/portal/apply-loan", label: "Apply Loan", icon: PenLine },
  { href: "/portal/contact", label: "Contact", icon: Headphones },
];

type MemberShellProps = {
  children: React.ReactNode;
  userName?: string;
};

export function MemberShell({ children, userName = "Member" }: MemberShellProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950">
      <aside className="fixed left-0 top-0 z-40 hidden h-screen w-80 border-r border-white/10 bg-[#061528] text-white shadow-2xl lg:block">
        <div className="flex h-full flex-col">
          <div className="border-b border-white/10 p-6">
            <p className="text-sm font-semibold text-sky-200">GPWCCU Member Portal</p>
            <h1 className="mt-1 text-xl font-black leading-tight">My Cooperative Account</h1>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto p-4">
            {memberNav.map((item) => {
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
                Member Access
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
                Secure Member Portal
              </p>
              <h2 className="mt-1 text-xl font-black tracking-tight text-[#061528] sm:text-2xl">
                Welcome, {userName}
              </h2>
            </div>

            <div className="hidden items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:flex">
              <BadgeDollarSign className="h-5 w-5 text-sky-600" />
              <div>
                <p className="text-xs text-slate-500">Loan Eligibility</p>
                <p className="text-sm font-bold text-[#061528]">2.5 × Savings</p>
              </div>
            </div>
          </div>

          <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {memberNav.map((item) => {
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

import {
  Building2,
  Clock,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { PageHeader, DataCard } from "@/components/ui/primitives";

export default function ContactOfficePage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Contact Office"
        title="GPWCCU Office Support"
        description="Contact the cooperative office for savings, loan, statement or account support."
      />

      <section className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <DataCard title="Cooperative Office" subtitle="Government Printing Workers' Co-operative Credit Union" icon={Building2}>
          <div className="space-y-2.5">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <MapPin className="h-4 w-4 text-sky-600" /> Address
              </p>
              <p className="mt-1 text-sm font-bold text-[#061528]">194 Royal Road, Beau Bassin</p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Phone className="h-4 w-4 text-sky-600" /> Phone
                </p>
                <p className="mt-1 text-sm font-bold text-[#061528]">466 6088</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Mail className="h-4 w-4 text-sky-600" /> Email
                </p>
                <p className="mt-1 text-sm font-bold text-[#061528]">gpwccu@hotmail.com</p>
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Clock className="h-4 w-4 text-sky-600" /> Office Hours
              </p>
              <p className="mt-1 text-sm font-bold text-[#061528]">Monday to Friday, office hours</p>
            </div>
            <div className="rounded-xl bg-[#061528] p-3.5 text-white">
              <p className="flex items-center gap-2 text-xs font-bold text-sky-200">
                <ShieldCheck className="h-4 w-4" /> Secure Member Support
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-300">
                For security, always quote your member number when requesting account support.
              </p>
            </div>
          </div>
        </DataCard>

        <DataCard title="How can we help?" subtitle="Common support requests" icon={MessageCircle}>
          <div className="grid gap-2.5">
            {[
              { icon: Building2, title: "Member Account Support", text: "For member profile, beneficiary or account information changes." },
              { icon: PiggyIcon, title: "Savings Enquiry", text: "For savings deposits, withdrawals and balance clarification." },
              { icon: MessageCircle, title: "Loan Enquiry", text: "For loan applications, repayment period and outstanding balance." },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
                  <div className="flex gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white ring-1 ring-slate-200">
                      <Icon className="h-4 w-4 text-sky-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#061528]">{item.title}</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{item.text}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50 p-3.5">
            <p className="text-xs font-bold text-sky-950">Recommended</p>
            <p className="mt-1 text-xs leading-5 text-sky-900">
              Call the office on <strong>466 6088</strong> or email <strong>gpwccu@hotmail.com</strong> with your full name and member number.
            </p>
          </div>
        </DataCard>
      </section>
    </div>
  );
}

function PiggyIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M19 10c1.1 0 2 .9 2 2v2a2 2 0 0 1-2 2h-1.2a6.5 6.5 0 0 1-2.3 2.2V21h-3v-1h-3v1h-3v-2.6A6.5 6.5 0 0 1 4 13.5C4 9.9 7.1 7 11 7h3.5l2-2v3.2c.6.5 1.1 1.1 1.5 1.8H19Z" />
      <path d="M8 10h.01" />
    </svg>
  );
}

import {
  Building2,
  Clock,
  Headphones,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
} from "lucide-react";

export default function ContactOfficePage() {
  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-[2rem] bg-[#061528] shadow-[0_24px_80px_rgba(15,23,42,0.18)]">
        <div className="relative p-6 text-white sm:p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.25),transparent_30%),linear-gradient(135deg,#061528_0%,#0b1f3a_52%,#123b63_100%)]" />
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-4 py-2 text-sm font-bold text-sky-100">
                <Headphones className="h-4 w-4" />
                Contact Office
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                GPWCCU Office Support
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Contact the cooperative office for savings, loan, statement or account support.
              </p>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-white/10 p-5 backdrop-blur-xl">
              <p className="text-sm font-bold text-sky-200">Office</p>
              <p className="mt-2 text-3xl font-black">Beau Bassin</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Cooperative Office
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            Government Printing Workers’ Co-operative Credit Union
          </h2>

          <div className="mt-6 space-y-4">
            <div className="rounded-3xl bg-slate-50 p-5">
              <p className="flex items-center gap-3 text-sm font-bold text-slate-500">
                <MapPin className="h-5 w-5 text-sky-600" />
                Address
              </p>
              <p className="mt-2 font-black leading-7 text-[#061528]">
                194 Royal Road, Beau Bassin
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-3xl bg-slate-50 p-5">
                <p className="flex items-center gap-3 text-sm font-bold text-slate-500">
                  <Phone className="h-5 w-5 text-sky-600" />
                  Phone
                </p>
                <p className="mt-2 font-black text-[#061528]">466 6088</p>
              </div>

              <div className="rounded-3xl bg-slate-50 p-5">
                <p className="flex items-center gap-3 text-sm font-bold text-slate-500">
                  <Mail className="h-5 w-5 text-sky-600" />
                  Email
                </p>
                <p className="mt-2 font-black text-[#061528]">gpwccu@hotmail.com</p>
              </div>
            </div>

            <div className="rounded-3xl bg-slate-50 p-5">
              <p className="flex items-center gap-3 text-sm font-bold text-slate-500">
                <Clock className="h-5 w-5 text-sky-600" />
                Office Hours
              </p>
              <p className="mt-2 font-black text-[#061528]">
                Monday to Friday, office hours
              </p>
            </div>

            <div className="rounded-3xl bg-[#061528] p-5 text-white">
              <p className="flex items-center gap-3 text-sm font-bold text-sky-200">
                <ShieldCheck className="h-5 w-5" />
                Secure Member Support
              </p>
              <p className="mt-3 text-sm leading-6 text-slate-300">
                For security, always quote your member number when requesting account support.
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_18px_50px_rgba(15,23,42,0.08)] sm:p-6">
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-sky-600">
            Support Request
          </p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#061528]">
            How can we help?
          </h2>

          <div className="mt-6 grid gap-4">
            {[
              {
                icon: Building2,
                title: "Member Account Support",
                text: "For member profile, beneficiary or account information changes.",
              },
              {
                icon: PiggyIcon,
                title: "Savings Enquiry",
                text: "For savings deposits, withdrawals and balance clarification.",
              },
              {
                icon: MessageCircle,
                title: "Loan Enquiry",
                text: "For loan applications, repayment period and outstanding balance.",
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <div
                  key={item.title}
                  className="rounded-3xl border border-slate-100 bg-slate-50 p-5"
                >
                  <div className="flex gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white ring-1 ring-slate-200">
                      <Icon className="h-6 w-6 text-sky-600" />
                    </div>
                    <div>
                      <h3 className="font-black text-[#061528]">{item.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-slate-500">{item.text}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 rounded-3xl border border-sky-200 bg-sky-50 p-5">
            <p className="text-sm font-black text-sky-950">Recommended</p>
            <p className="mt-2 text-sm font-semibold leading-6 text-sky-900">
              Call the office on <strong>466 6088</strong> or email{" "}
              <strong>gpwccu@hotmail.com</strong> with your full name and member number.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function PiggyIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M19 10c1.1 0 2 .9 2 2v2a2 2 0 0 1-2 2h-1.2a6.5 6.5 0 0 1-2.3 2.2V21h-3v-1h-3v1h-3v-2.6A6.5 6.5 0 0 1 4 13.5C4 9.9 7.1 7 11 7h3.5l2-2v3.2c.6.5 1.1 1.1 1.5 1.8H19Z" />
      <path d="M8 10h.01" />
    </svg>
  );
}

import { Activity, ShieldCheck, ShipWheel, SquareTerminal } from "lucide-react";
import type { ReactNode } from "react";

import { AppLogo } from "@/components/app-logo";
import { APP_CONFIG } from "@/config/app-config";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Branding panel */}
      <div className="relative isolate m-4 hidden flex-col justify-between overflow-hidden rounded-2xl bg-neutral-950 p-10 text-white lg:flex">
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <div className="absolute inset-0 bg-radial-[at_75%_15%] from-lime-300 from-15% via-lime-500 via-35% to-neutral-950 to-65%" />
          <div className="absolute -top-10 -right-16 size-96 rounded-full bg-radial-[at_35%_25%] from-white/90 via-lime-300/50 via-35% to-lime-700/70 shadow-2xl inset-ring-2 inset-ring-white/50">
            <ShipWheel className="absolute inset-12 size-72 text-lime-950/45" strokeWidth={0.75} />
          </div>
          <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-neutral-950 from-60% to-transparent" />
        </div>

        <div className="relative z-10 flex items-center gap-2.5">
          <AppLogo className="size-8" />
          <span className="text-lg font-medium tracking-tight">{APP_CONFIG.name}</span>
        </div>

        <div className="relative z-10 flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h1 className="max-w-md text-5xl leading-tight font-light tracking-tight text-balance">
              Your clusters, one command center.
            </h1>
            <p className="max-w-md text-sm text-white/75 leading-relaxed">
              Sign in to manage workloads, follow resource usage, stream pod logs and run commands in containers —
              across every kubeconfig context you operate.
            </p>
          </div>

          <ul className="flex flex-col gap-3.5">
            {[
              { icon: Activity, title: "Cluster usage", desc: "CPU, memory and pod health across the fleet" },
              { icon: ShieldCheck, title: "Security checks", desc: "Findings with remediation guidance" },
              { icon: SquareTerminal, title: "Web terminal", desc: "Run commands in any container" },
            ].map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-lime-300">
                  <Icon className="size-4" />
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-semibold">{title}</span>
                  <span className="text-xs text-white/70">{desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-white/70">{APP_CONFIG.copyright}</p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

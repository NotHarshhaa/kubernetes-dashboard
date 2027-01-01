import { cn } from "cn";

import Link from "next/link";
import type { ReactNode } from "react";

import { AuthGuard } from "@/app/(main)/dashboard/_components/auth-guard";
import { AppLogo } from "@/components/app-logo";
import { APP_CONFIG } from "@/config/app-config";

import { AccountMenu } from "./_components/header/account-menu";
import { ContextSwitcher } from "./_components/header/context-switcher";
import { DemoBadge } from "./_components/header/demo-badge";
import { LayoutControls } from "./_components/header/layout-controls";
import { MainNav, MobileNav } from "./_components/header/main-nav";
import { SearchDialog } from "./_components/header/search-dialog";
import { ThemeSwitcher } from "./_components/header/theme-switcher";

const CONTENT_WIDTH =
  "w-full px-4 md:px-6 [html[data-content-layout=centered]_&]:mx-auto [html[data-content-layout=centered]_&]:max-w-screen-2xl";

export default function Layout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-svh flex-col overflow-x-clip">
      <header className="[html[data-navbar-style=sticky]_&]:bg-background/85 [html[data-navbar-style=sticky]_&]:sticky [html[data-navbar-style=sticky]_&]:top-0 [html[data-navbar-style=sticky]_&]:z-40 [html[data-navbar-style=sticky]_&]:backdrop-blur-md">
        <div className={cn(CONTENT_WIDTH, "flex h-16 items-center justify-between gap-3")}>
          <div className="flex min-w-0 items-center gap-2.5">
            <MobileNav />
            <Link
              href="/dashboard/overview"
              prefetch={false}
              aria-label={APP_CONFIG.name}
              className="focus-visible:ring-ring/50 flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-3 max-sm:hidden"
            >
              <AppLogo className="size-9 shrink-0" />
              <span className="text-base font-medium whitespace-nowrap max-xl:hidden">Kubernetes</span>
            </Link>
            <DemoBadge />
          </div>
          <MainNav />
          <div className="flex items-center gap-1.5">
            <SearchDialog />
            <ContextSwitcher />
            <ThemeSwitcher />
            <LayoutControls />
            <AccountMenu />
          </div>
        </div>
      </header>
      {/* Pages can set data-content-padding="false" to render full-bleed app layouts. */}
      <main
        className={cn(
          CONTENT_WIDTH,
          "min-w-0 flex-1 pt-3 pb-8 has-data-[content-padding=false]:p-0",
          // Cards stand out by their fill here, so they need no outline.
          "**:data-[slot=card]:rounded-2xl **:data-[slot=card]:ring-0",
        )}
      >
        <AuthGuard>{children}</AuthGuard>
      </main>
    </div>
  );
}

"use client";

import { cn } from "cn";
import { ChevronDown, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { type NavItem, sidebarItems } from "@/navigation/sidebar/sidebar-items";

const PILL =
  "focus-visible:ring-ring/50 flex h-9 items-center gap-2 rounded-full px-4 text-sm outline-none transition-colors focus-visible:ring-3";
const pillClass = (isActive: boolean) =>
  cn(PILL, isActive ? "bg-primary text-primary-foreground" : "bg-card hover:bg-surface data-[state=open]:bg-surface");

function NewBadge({ item }: { item: NavItem }) {
  if (!item.badge) return null;
  return <Badge className="bg-highlight text-highlight-foreground ml-auto capitalize">{item.badge}</Badge>;
}

/** The navigation bar of wide screens. */
export function MainNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
      {sidebarItems
        .filter((group) => !group.secondary)
        .map((group) => {
          const isActive = group.items.some((item) => item.url === pathname);
          const Icon = group.icon;
          if (group.items.length === 1) {
            return (
              <Link
                key={group.id}
                href={group.items[0].url}
                prefetch={false}
                aria-current={isActive ? "page" : undefined}
                className={pillClass(isActive)}
              >
                <Icon className="size-4" />
                {group.label}
              </Link>
            );
          }
          return (
            <DropdownMenu key={group.id}>
              <DropdownMenuTrigger className={pillClass(isActive)}>
                <Icon className="size-4" />
                {group.label}
                <ChevronDown className="size-3.5 opacity-60" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-60 p-1.5">
                {group.items.map((item) => (
                  <DropdownMenuItem key={item.id} asChild className="h-9 gap-2.5 px-3">
                    <Link
                      href={item.url}
                      prefetch={false}
                      aria-current={item.url === pathname ? "page" : undefined}
                      className="aria-[current=page]:bg-accent aria-[current=page]:font-medium"
                    >
                      <item.icon />
                      {item.title}
                      <NewBadge item={item} />
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        })}
    </nav>
  );
}

/** The same screens in a side panel, for narrow screens. */
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="icon-lg" className="lg:hidden" aria-label="Open navigation">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="bg-card gap-0">
        <SheetHeader>
          <SheetTitle>Navigation</SheetTitle>
          <SheetDescription className="sr-only">All screens of the dashboard</SheetDescription>
        </SheetHeader>
        <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pb-6">
          {sidebarItems.map((group) => (
            <section key={group.id} className="mb-4">
              <h3 className="text-muted-foreground px-3 pb-1 text-xs">{group.label}</h3>
              {group.items.map((item) => {
                const isActive = item.url === pathname;
                return (
                  <Link
                    key={item.id}
                    href={item.url}
                    prefetch={false}
                    onClick={() => setOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      PILL,
                      "h-10 px-3",
                      isActive ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    <item.icon className="size-4" />
                    {item.title}
                    <NewBadge item={item} />
                  </Link>
                );
              })}
            </section>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

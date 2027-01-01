import { cn } from "cn";

import { TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Tabs that switch the content of a page section: a row of pills. */
export function SectionTabsList({ className, ...props }: React.ComponentProps<typeof TabsList>) {
  return (
    <TabsList
      className={cn(
        "h-auto! w-full max-w-full justify-start gap-1.5 overflow-x-auto bg-transparent p-0 [scrollbar-width:none]",
        className,
      )}
      {...props}
    />
  );
}

export function SectionTabsTrigger({
  className,
  count,
  children,
  ...props
}: React.ComponentProps<typeof TabsTrigger> & { count?: number }) {
  return (
    <TabsTrigger
      className={cn(
        "group/pill bg-foreground/5 text-foreground data-active:bg-primary! data-active:text-primary-foreground! h-9 flex-none gap-2 rounded-full px-4 font-normal shadow-none!",
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined && (
        <span className="bg-surface text-foreground group-data-active/pill:bg-highlight group-data-active/pill:text-highlight-foreground -mr-1.5 min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums">
          {String(count).padStart(2, "0")}
        </span>
      )}
    </TabsTrigger>
  );
}

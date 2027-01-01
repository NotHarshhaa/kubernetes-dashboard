"use client";

import { Search } from "lucide-react";

import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { type NavItem, sidebarItems } from "@/navigation/sidebar/sidebar-items";

interface SearchItem extends NavItem {
  group: string;
}

const searchItems: SearchItem[] = sidebarItems.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label })),
);

// Matches whole typed words. The default fuzzy filter also matches scattered letters, so "topo" found GitOps first.
function matchScreen(value: string, search: string) {
  const name = value.toLowerCase();
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((word) => name.includes(word))) return 0;
  return name.startsWith(words[0] ?? "") ? 1 : 0.5;
}

function groupBy(items: SearchItem[]) {
  const groups = [...new Set(items.map((item) => item.group))];
  return groups.map((group) => ({
    group,
    items: items.filter((item) => item.group === group),
  }));
}

export function SearchDialog() {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const router = useRouter();

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "j" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const handleOpenChange = (value: boolean) => {
    setOpen(value);
    if (!value) setQuery("");
  };

  const handleSelect = (item: SearchItem) => {
    handleOpenChange(false);
    router.push(item.url);
  };

  const renderGroups = (items: SearchItem[]) =>
    groupBy(items).map(({ group, items: groupItems }, index) => (
      <React.Fragment key={group}>
        {index > 0 && <CommandSeparator />}
        <CommandGroup heading={group}>
          {groupItems.map((item) => (
            <CommandItem
              key={`${group}-${item.id}`}
              value={`${item.title} ${item.group}`}
              onSelect={() => handleSelect(item)}
            >
              <span className="flex min-w-0 items-center gap-2">
                <item.icon />
                <span className="truncate">{item.title}</span>
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </React.Fragment>
    ));

  return (
    <>
      <Button
        onClick={() => handleOpenChange(true)}
        variant="outline"
        className="bg-card text-muted-foreground h-9 justify-start border-transparent px-3 font-normal 2xl:w-52"
      >
        <Search data-icon="inline-start" />
        <span className="max-2xl:sr-only">Go to a screen</span>
        <kbd className="bg-muted ml-auto hidden 2xl:inline-flex h-5 items-center gap-1 rounded border px-1.5 text-[10px] font-medium select-none">
          Ctrl J
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={handleOpenChange}>
        <Command filter={matchScreen}>
          <CommandInput placeholder="Go to a screen…" value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            {renderGroups(searchItems)}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}

import type { LucideIcon } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";

/** Placeholder rows shown while a table loads. */
export function TableLoading({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <TableRow key={row}>
      <TableCell colSpan={columns} className="h-12">
        <Skeleton className="h-5 w-full" />
      </TableCell>
    </TableRow>
  ));
}

interface TableEmptyProps {
  columns: number;
  icon: LucideIcon;
  message: string;
  /** The rows could not be loaded, so an empty table does not mean that the cluster has none. */
  failed?: boolean;
}

export function TableEmpty({ columns, icon: Icon, message, failed = false }: TableEmptyProps) {
  return (
    <TableRow>
      <TableCell colSpan={columns} className="h-24 text-center">
        <div className="text-muted-foreground flex flex-col items-center gap-1.5 text-xs">
          <Icon className="size-5 opacity-50" />
          {failed ? "Could not be loaded" : message}
        </div>
      </TableCell>
    </TableRow>
  );
}

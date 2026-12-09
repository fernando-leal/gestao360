"use client";

import * as React from "react";
import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Columns3,
  Rows3,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateBR, formatDateTimeBR } from "@/lib/dates";
import { formatMoney, formatMoneySigned, formatPercent, formatQuantity, toNumber } from "@/lib/format";
import { Input, Select } from "./ui/input";
import { Button } from "./ui/button";
import { StatusBadge } from "./ui/badge";
import { Checkbox } from "./ui/controls";
import { EmptyState } from "./empty-state";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export type DataTableFormat =
  | "text"
  | "money"
  | "signedMoney"
  | "date"
  | "datetime"
  | "number"
  | "percent"
  | "badge"
  | "boolean"
  | "link"
  | "quantity";

export type DataTableColumn = {
  key: string;
  label: string;
  format?: DataTableFormat;
  align?: "left" | "right" | "center";
  sortable?: boolean;
  hidden?: boolean;
  mobile?: boolean;
  className?: string;
  headerClassName?: string;
  width?: string;
  hrefKey?: string;
  decimals?: number;
  emptyLabel?: string;
};

export type DataTableRow = Record<string, unknown> & { id: string | number };

export type DataTableAction = {
  label: string;
  hrefKey: string;
  variant?: "default" | "outline" | "ghost";
};

export function DataTable({
  columns,
  rows,
  searchPlaceholder = "Pesquisar...",
  searchable = true,
  actions,
  actionsLabel = "Ações",
  emptyTitle = "Nenhum registro encontrado",
  emptyDescription = "Ajuste os filtros ou cadastre um novo registro.",
  emptyAction,
  initialPageSize = 25,
  toolbarExtra,
  selectable = false,
  stickyFirstColumn = false,
  maxHeight = "calc(100vh - 260px)",
  footer,
}: {
  columns: DataTableColumn[];
  rows: DataTableRow[];
  searchPlaceholder?: string;
  searchable?: boolean;
  actions?: DataTableAction[];
  actionsLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  initialPageSize?: number;
  toolbarExtra?: React.ReactNode;
  selectable?: boolean;
  stickyFirstColumn?: boolean;
  maxHeight?: string;
  footer?: React.ReactNode;
}) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(() =>
    Object.fromEntries(columns.filter((c) => c.hidden).map((c) => [c.key, false])),
  );
  const [density, setDensity] = React.useState<"compact" | "comfortable">("compact");
  const [rowSelection, setRowSelection] = React.useState<Record<string, boolean>>({});
  const [pagination, setPagination] = React.useState({ pageIndex: 0, pageSize: initialPageSize });

  const tableColumns = React.useMemo<ColumnDef<DataTableRow>[]>(
    () =>
      columns.map((col) => ({
        id: col.key,
        accessorFn: (row) => row[col.key],
        header: col.label,
        enableSorting: col.sortable !== false,
        sortingFn: (a, b) => {
          const av = a.original[col.key];
          const bv = b.original[col.key];
          if (col.format === "money" || col.format === "signedMoney" || col.format === "number" || col.format === "percent" || col.format === "quantity") {
            return (toNumber(av as string | number | null) ?? -Infinity) - (toNumber(bv as string | number | null) ?? -Infinity);
          }
          if (col.format === "date" || col.format === "datetime") {
            return String(av ?? "").localeCompare(String(bv ?? ""));
          }
          return String(av ?? "").localeCompare(String(bv ?? ""), "pt-BR", { numeric: true });
        },
        cell: ({ row }) => renderCell(row.original, col),
      })),
    [columns],
  );

  const table = useReactTable({
    data: rows,
    columns: tableColumns,
    state: { sorting, globalFilter, columnVisibility, rowSelection, pagination },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    globalFilterFn: (row, _columnId, filterValue) => {
      const needle = String(filterValue).toLowerCase();
      return Object.values(row.original).some((value) => String(value ?? "").toLowerCase().includes(needle));
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: false,
  });

  const total = table.getFilteredRowModel().rows.length;
  const pageCount = table.getPageCount();
  const pageIndex = table.getState().pagination.pageIndex;
  const visibleCols = table.getVisibleLeafColumns().length + (selectable ? 1 : 0) + (actions?.length ? 1 : 0);
  const selectedCount = Object.values(rowSelection).filter(Boolean).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 items-center gap-2">
          {searchable ? (
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-8 pl-8 text-xs"
              />
            </div>
          ) : null}
          {selectable && selectedCount > 0 ? (
            <span className="text-xs text-muted-foreground">{selectedCount} selecionado(s)</span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {toolbarExtra}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Columns3 /> Colunas
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
              <DropdownMenuLabel>Colunas visíveis</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {table.getAllLeafColumns().map((column) => {
                const meta = columns.find((c) => c.key === column.id);
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(!!value)}
                    onSelect={(e) => e.preventDefault()}
                  >
                    {meta?.label ?? column.id}
                  </DropdownMenuCheckboxItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDensity((d) => (d === "compact" ? "comfortable" : "compact"))}
            title="Alternar densidade"
          >
            <Rows3 /> {density === "compact" ? "Compacta" : "Confortável"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="iconSm" title="Registros por página">
                <SlidersHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Registros por página</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {[10, 25, 50, 100, 200].map((size) => (
                <DropdownMenuCheckboxItem
                  key={size}
                  checked={pagination.pageSize === size}
                  onCheckedChange={() => setPagination((p) => ({ ...p, pageIndex: 0, pageSize: size }))}
                  onSelect={(e) => e.preventDefault()}
                >
                  {size}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Tabela desktop */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <div className="overflow-auto" style={{ maxHeight }}>
          <table className="w-full caption-bottom border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {selectable ? (
                    <th className="w-9 border-b border-border px-3 py-2">
                      <Checkbox
                        checked={table.getIsAllPageRowsSelected()}
                        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                        aria-label="Selecionar todos"
                      />
                    </th>
                  ) : null}
                  {headerGroup.headers.map((header, index) => {
                    const col = columns.find((c) => c.key === header.column.id)!;
                    const sorted = header.column.getIsSorted();
                    return (
                      <th
                        key={header.id}
                        className={cn(
                          "whitespace-nowrap border-b border-border px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
                          col?.align === "right" && "text-right",
                          col?.align === "center" && "text-center",
                          stickyFirstColumn && index === 0 && "sticky left-0 z-20 bg-muted/95",
                          col?.headerClassName,
                        )}
                        style={col?.width ? { width: col.width, minWidth: col.width } : undefined}
                      >
                        {header.column.getCanSort() ? (
                          <button
                            className={cn("inline-flex items-center gap-1 hover:text-foreground", col?.align === "right" && "flex-row-reverse")}
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sorted === "asc" ? <ArrowUp className="size-3" /> : sorted === "desc" ? <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
                          </button>
                        ) : (
                          flexRender(header.column.columnDef.header, header.getContext())
                        )}
                      </th>
                    );
                  })}
                  {actions?.length ? (
                    <th className="whitespace-nowrap border-b border-border px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {actionsLabel}
                    </th>
                  ) : null}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols}>
                    <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    className="border-b border-border/70 transition-colors last:border-0 hover:bg-muted/40 data-[state=selected]:bg-accent"
                  >
                    {selectable ? (
                      <td className="px-3 py-1.5">
                        <Checkbox
                          checked={row.getIsSelected()}
                          onCheckedChange={(value) => row.toggleSelected(!!value)}
                          aria-label="Selecionar linha"
                        />
                      </td>
                    ) : null}
                    {row.getVisibleCells().map((cell, index) => {
                      const col = columns.find((c) => c.key === cell.column.id)!;
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            "px-3",
                            density === "compact" ? "py-1.5" : "py-3",
                            col?.align === "right" && "text-right tabular",
                            col?.align === "center" && "text-center",
                            stickyFirstColumn && index === 0 && "sticky left-0 z-[5] bg-card",
                            col?.className,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      );
                    })}
                    {actions?.length ? (
                      <td className="whitespace-nowrap px-3 py-1.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {actions.map((action) => {
                            const href = row.original[action.hrefKey];
                            if (!href) return null;
                            return (
                              <Link
                                key={action.label}
                                href={String(href)}
                                className="rounded-md px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent"
                              >
                                {action.label}
                              </Link>
                            );
                          })}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cartões no mobile */}
      <div className="space-y-2 md:hidden">
        {table.getRowModel().rows.length === 0 ? (
          <div className="rounded-xl border border-border bg-card">
            <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
          </div>
        ) : (
          table.getRowModel().rows.map((row) => {
            const cardCols = columns.filter((c) => c.mobile !== false).slice(0, 5);
            return (
              <div key={row.id} className="rounded-xl border border-border bg-card p-3 shadow-sm">
                <div className="space-y-1.5">
                  {cardCols.map((col) => (
                    <div key={col.key} className="flex items-start justify-between gap-3 text-xs">
                      <span className="shrink-0 text-muted-foreground">{col.label}</span>
                      <span className={cn("text-right font-medium", col.align === "right" && "tabular")}>
                        {renderCell(row.original, col)}
                      </span>
                    </div>
                  ))}
                </div>
                {actions?.length ? (
                  <div className="mt-2 flex flex-wrap justify-end gap-1 border-t border-border pt-2">
                    {actions.map((action) => {
                      const href = row.original[action.hrefKey];
                      if (!href) return null;
                      return (
                        <Link key={action.label} href={String(href)} className="rounded-md px-2 py-1 text-[11px] font-medium text-primary hover:bg-accent">
                          {action.label}
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {total === 0 ? "Nenhum registro" : `${table.getRowModel().rows.length} de ${total} registro(s)`}
        </p>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="iconSm" onClick={() => table.setPageIndex(0)} disabled={!table.getCanPreviousPage()} title="Primeira página">
            <ChevronsLeft />
          </Button>
          <Button variant="outline" size="iconSm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} title="Página anterior">
            <ChevronLeft />
          </Button>
          <span className="min-w-24 px-2 text-center text-xs text-muted-foreground">
            {pageCount === 0 ? "0 / 0" : `${pageIndex + 1} / ${pageCount}`}
          </span>
          <Button variant="outline" size="iconSm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} title="Próxima página">
            <ChevronRight />
          </Button>
          <Button variant="outline" size="iconSm" onClick={() => table.setPageIndex(pageCount - 1)} disabled={!table.getCanNextPage()} title="Última página">
            <ChevronsRight />
          </Button>
        </div>
      </div>
      {footer}
    </div>
  );
}

function renderCell(row: DataTableRow, col: DataTableColumn): React.ReactNode {
  const value = row[col.key];
  const href = col.hrefKey ? row[col.hrefKey] : null;
  if (value === null || value === undefined || value === "") {
    return <span className="text-muted-foreground">{col.emptyLabel ?? "—"}</span>;
  }
  let content: React.ReactNode;
  switch (col.format) {
    case "money":
      content = <span className="tabular">{formatMoney(value as string | number)}</span>;
      break;
    case "signedMoney": {
      const n = toNumber(value as string | number);
      content = (
        <span className={cn("tabular font-semibold", n === null ? "" : n < 0 ? "text-danger" : n > 0 ? "text-warning" : "text-muted-foreground")}>
          {formatMoneySigned(value as string | number)}
        </span>
      );
      break;
    }
    case "quantity":
      content = <span className="tabular">{formatQuantity(value as string | number, col.decimals ?? 0)}</span>;
      break;
    case "number":
      content = <span className="tabular">{new Intl.NumberFormat("pt-BR").format(Number(value))}</span>;
      break;
    case "percent":
      content = <span className="tabular">{formatPercent(Number(value))}</span>;
      break;
    case "date":
      content = <span className="whitespace-nowrap tabular">{formatDateBR(value as string | Date)}</span>;
      break;
    case "datetime":
      content = <span className="whitespace-nowrap tabular">{formatDateTimeBR(value as string | Date)}</span>;
      break;
    case "badge":
      content = <StatusBadge value={String(value)} />;
      break;
    case "boolean":
      content = value ? "Sim" : "Não";
      break;
    case "link":
      content = (
        <Link href={String(href ?? "#")} className="font-medium text-primary hover:underline">
          {String(value)}
        </Link>
      );
      break;
    default:
      content = String(value);
  }
  if (href && col.format !== "link") {
    return (
      <Link href={String(href)} className="hover:text-primary">
        {content}
      </Link>
    );
  }
  return content;
}

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "./ui/card";

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  href,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "success" | "danger" | "warning" | "info";
  href?: string;
  className?: string;
}) {
  const tones: Record<string, string> = {
    default: "bg-muted text-muted-foreground",
    success: "bg-success-soft text-success",
    danger: "bg-danger-soft text-danger",
    warning: "bg-warning-soft text-warning",
    info: "bg-info-soft text-info",
  };
  const inner = (
    <Card
      className={cn(
        "group relative flex h-full flex-col gap-2 p-4 transition-colors",
        href && "hover:border-primary/40 hover:bg-muted/30",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
        {icon ? <span className={cn("flex size-7 items-center justify-center rounded-md [&_svg]:size-3.5", tones[tone])}>{icon}</span> : null}
      </div>
      <p className="tabular text-xl font-semibold leading-tight tracking-tight text-foreground">{value}</p>
      {hint ? <div className="text-[11px] leading-snug text-muted-foreground">{hint}</div> : null}
      {href ? (
        <ArrowUpRight className="absolute bottom-3 right-3 size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      ) : null}
    </Card>
  );
  return href ? (
    <Link href={href} className="block h-full focus-visible:outline-none">
      {inner}
    </Link>
  ) : (
    inner
  );
}

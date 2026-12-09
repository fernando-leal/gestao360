"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/format";
import { formatDateBR } from "@/lib/dates";

function moneyTick(value: number) {
  if (Math.abs(value) >= 1000) return `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
}

const tooltipStyle = {
  borderRadius: 10,
  border: "1px solid var(--border)",
  background: "var(--card)",
  color: "var(--foreground)",
  fontSize: 11,
  boxShadow: "0 8px 24px rgb(0 0 0 / 0.08)",
} as const;

export function SerieFinanceira({ data }: { data: { data: string; faltas: number; sobras: number; vendas: number }[] }) {
  const formatado = React.useMemo(
    () =>
      data.map((d) => ({
        ...d,
        label: formatDateBR(d.data).slice(0, 5),
      })),
    [data],
  );
  if (formatado.length === 0) {
    return <p className="px-3 py-16 text-center text-xs text-muted-foreground">Sem lançamentos no período.</p>;
  }
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={formatado} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="gradVendas" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tickFormatter={moneyTick} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={42} />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(value, name) => [formatMoney(Number(value)), String(name)]}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Area type="monotone" dataKey="vendas" name="Vendas" stroke="#2563eb" fill="url(#gradVendas)" strokeWidth={2} />
          <Area type="monotone" dataKey="faltas" name="Faltas" stroke="#dc2626" fill="transparent" strokeWidth={1.5} />
          <Area type="monotone" dataKey="sobras" name="Sobras" stroke="#d97706" fill="transparent" strokeWidth={1.5} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DistribuicaoCaixa({
  semDivergencia,
  faltas,
  sobras,
  pendentes,
}: {
  semDivergencia: number;
  faltas: number;
  sobras: number;
  pendentes: number;
}) {
  const dados = [
    { nome: "Sem divergência", valor: semDivergencia, cor: "#16a34a" },
    { nome: "Falta", valor: faltas, cor: "#dc2626" },
    { nome: "Sobra", valor: sobras, cor: "#d97706" },
    { nome: "Pendente", valor: pendentes, cor: "#94a3b8" },
  ].filter((d) => d.valor > 0);
  const total = dados.reduce((acc, d) => acc + d.valor, 0);
  if (total === 0) {
    return <p className="px-3 py-16 text-center text-xs text-muted-foreground">Nenhuma conferência registrada hoje.</p>;
  }
  return (
    <div className="flex h-[220px] items-center">
      <div className="h-full flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={dados} dataKey="valor" nameKey="nome" innerRadius={54} outerRadius={78} paddingAngle={2} strokeWidth={0}>
              {dados.map((d) => (
                <Cell key={d.nome} fill={d.cor} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(value) => `${Number(value)} empresa(s)`} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="w-36 space-y-1.5">
        {dados.map((d) => (
          <div key={d.nome} className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full" style={{ background: d.cor }} />
              {d.nome}
            </span>
            <span className="font-semibold tabular">{d.valor}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RankingDivergencias({
  data,
}: {
  data: { codigo: string; nomeFantasia: string; valorFaltas: number; valorSobras: number }[];
}) {
  const formatado = data
    .filter((d) => d.valorFaltas > 0 || d.valorSobras > 0)
    .sort((a, b) => b.valorFaltas - a.valorFaltas)
    .slice(0, 8);
  if (formatado.length === 0) {
    return <p className="px-3 py-16 text-center text-xs text-muted-foreground">Nenhuma falta ou sobra no mês.</p>;
  }
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={formatado} layout="vertical" margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
          <XAxis type="number" tickFormatter={moneyTick} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="codigo" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} width={28} />
          <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [formatMoney(Number(value)), String(name)]} />
          <Bar dataKey="valorFaltas" name="Faltas" fill="#dc2626" radius={[0, 3, 3, 0]} barSize={12} />
          <Bar dataKey="valorSobras" name="Sobras" fill="#d97706" radius={[0, 3, 3, 0]} barSize={12} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

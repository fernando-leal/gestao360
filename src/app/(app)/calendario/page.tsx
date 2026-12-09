import Link from "next/link";
import { and, eq, gte, isNull, lte, or } from "drizzle-orm";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { getDb, schema } from "@/db";
import { requirePermission, hasPermission } from "@/lib/auth";
import { calendarioDaEmpresa } from "@/lib/calendar";
import { addDaysISO, endOfMonthISO, formatDateBR, isDateISO, isoWeekday, listDates, monthLabel, startOfMonthISO, todayISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CalendarioClient, type CalendarioDia } from "./calendario-client";

export const metadata = { title: "Calendário operacional" };

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: Promise<{ empresa?: string; mes?: string }>;
}) {
  const user = await requirePermission("calendario.ver");
  const params = await searchParams;
  const hoje = todayISO();
  const empresaId = Number(params.empresa) && user.empresas.some((e) => e.id === Number(params.empresa))
    ? Number(params.empresa)
    : user.empresas[0]?.id ?? 0;
  const mesSolicitado = `${params.mes}-01`;
  const base = isDateISO(mesSolicitado) ? mesSolicitado : startOfMonthISO(hoje);
  const inicio = startOfMonthISO(base);
  const fim = endOfMonthISO(base);

  const calendario = empresaId ? await calendarioDaEmpresa(empresaId) : null;
  const { db } = await getDb();

  const [excecoes, previstas] = await Promise.all([
    calendario
      ? db
          .select({
            id: schema.excecoesCalendario.id,
            data: schema.excecoesCalendario.data,
            tipo: schema.excecoesCalendario.tipo,
            descricao: schema.excecoesCalendario.descricao,
            empresaId: schema.excecoesCalendario.empresaId,
          })
          .from(schema.excecoesCalendario)
          .where(
            and(
              eq(schema.excecoesCalendario.calendarioId, calendario.id),
              gte(schema.excecoesCalendario.data, inicio),
              lte(schema.excecoesCalendario.data, fim),
              or(isNull(schema.excecoesCalendario.empresaId), eq(schema.excecoesCalendario.empresaId, empresaId)),
            ),
          )
          .orderBy(schema.excecoesCalendario.data)
      : [],
    empresaId
      ? db
          .select({
            data: schema.conferenciasPrevistas.data,
            modulo: schema.conferenciasPrevistas.modulo,
            concluidaEm: schema.conferenciasPrevistas.concluidaEm,
          })
          .from(schema.conferenciasPrevistas)
          .where(
            and(
              eq(schema.conferenciasPrevistas.empresaId, empresaId),
              isNull(schema.conferenciasPrevistas.suspensaEm),
              gte(schema.conferenciasPrevistas.data, inicio),
              lte(schema.conferenciasPrevistas.data, fim),
            ),
          )
      : [],
  ]);

  const porData = new Map<string, typeof excecoes>();
  for (const ex of excecoes) {
    const lista = porData.get(ex.data) ?? [];
    lista.push(ex);
    porData.set(ex.data, lista);
  }
  const prevMap = new Map<string, { caixa: boolean | null; estoque: boolean | null }>();
  for (const p of previstas) {
    const atual = prevMap.get(p.data) ?? { caixa: null, estoque: null };
    if (p.modulo === "caixa") atual.caixa = !!p.concluidaEm;
    else atual.estoque = !!p.concluidaEm;
    prevMap.set(p.data, atual);
  }

  const diasSemana = calendario?.diasSemana ?? [1, 2, 3, 4, 5, 6];
  const dias: CalendarioDia[] = listDates(inicio, fim).map((data) => {
    const exs = porData.get(data) ?? [];
    const extraordinaria = exs.some((e) => e.tipo === "extraordinaria");
    const bloqueio = exs.some((e) => e.tipo !== "extraordinaria");
    const operacional = extraordinaria || (diasSemana.includes(isoWeekday(data)) && !bloqueio);
    const prev = prevMap.get(data);
    return {
      data,
      operacional,
      excecoes: exs.map((e) => ({ tipo: e.tipo, descricao: e.descricao, empresaId: e.empresaId })),
      caixa: prev?.caixa ?? null,
      estoque: prev?.estoque ?? null,
    };
  });

  const inicioGrade = inicio;
  const diasAntes = isoWeekday(inicioGrade) - 1;

  const empresas = user.empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia }));
  const mesAnterior = monthLabel(addDaysISO(inicio, -1));
  const mesSeguinte = monthLabel(addDaysISO(fim, 1));
  const ymAnterior = addDaysISO(inicio, -1).slice(0, 7);
  const ymSeguinte = addDaysISO(fim, 1).slice(0, 7);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Calendário operacional"
        description="Dias operacionais de segunda a sábado. Domingos e feriados não geram conferência; exceções podem suspender ou criar dias extraordinários."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline">{calendario?.nome ?? "Calendário padrão"}</Badge>
            <Badge variant="info">{dias.filter((d) => d.operacional).length} dia(s) operacional(is)</Badge>
          </div>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/calendario?empresa=${empresaId}&mes=${ymAnterior}`}><ChevronLeft /> {mesAnterior}</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/calendario?empresa=${empresaId}&mes=${ymSeguinte}`}>{mesSeguinte} <ChevronRight /></Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/calendario?empresa=${empresaId}&mes=${hoje.slice(0, 7)}`}>Hoje</Link>
            </Button>
          </>
        }
      />

      <CalendarioClient
        dias={dias}
        diasAntes={diasAntes}
        empresas={empresas}
        empresaId={empresaId}
        mes={base.slice(0, 7)}
        calendarioId={calendario?.id ?? null}
        podeGerenciar={hasPermission(user, "calendario.gerenciar")}
        podeGerenciarGlobal={user.isAdmin || user.todasEmpresas}
      />

      <div className="grid gap-2 text-[10px] text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded bg-success" /> Operacional previsto</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded bg-muted" /> Não operacional (domingo/feriado)</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded bg-info" /> Exceção extraordinária</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded bg-warning" /> Exceção de bloqueio</span>
      </div>

      <p className="text-[10px] text-muted-foreground">
        A geração de conferências é idempotente: dias já previstos não são duplicados e o histórico existente é preservado.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href={`/pendencias?empresa=${empresaId}`}><RefreshCw /> Ver pendências</Link>
        </Button>
        <span className="text-[10px] text-muted-foreground">Período exibido: {formatDateBR(inicio)} a {formatDateBR(fim)}</span>
      </div>
    </div>
  );
}

import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { formatDateTimeBR, isDateISO } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

export const metadata = { title: "Auditoria" };
const POR_PAGINA = 50;

export default async function AuditoriaPage({ searchParams }: {
  searchParams: Promise<{ empresa?: string; modulo?: string; de?: string; ate?: string; pagina?: string }>;
}) {
  const user = await requirePermission("auditoria.ver");
  const params = await searchParams;
  const { db } = await getDb();
  const logs = schema.logsAuditoria;
  const empresas = user.empresas.map((empresa) => empresa.id);
  const empresaId = Number(params.empresa);
  const modulo = typeof params.modulo === "string" ? params.modulo.slice(0, 80) : "";
  const de = isDateISO(params.de) ? params.de : "";
  const ate = isDateISO(params.ate) ? params.ate : "";
  const pagina = Math.max(1, Math.min(100000, Math.trunc(Number(params.pagina) || 1)));
  const filtro = and(
    user.isAdmin ? undefined : empresas.length ? inArray(logs.empresaId, empresas) : sql`false`,
    params.empresa ? empresas.includes(empresaId) ? eq(logs.empresaId, empresaId) : sql`false` : undefined,
    modulo ? eq(logs.modulo, modulo) : undefined,
    de ? sql`${logs.criadoEm} >= (${de}::date::timestamp AT TIME ZONE 'America/Sao_Paulo')` : undefined,
    ate ? sql`${logs.criadoEm} < ((${ate}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')` : undefined,
  );
  const registros = await db.select({ log: logs, usuario: schema.usuarios.nome, empresa: schema.empresas.nomeFantasia })
    .from(logs).leftJoin(schema.usuarios, eq(schema.usuarios.id, logs.usuarioId))
    .leftJoin(schema.empresas, eq(schema.empresas.id, logs.empresaId))
    .where(filtro).orderBy(desc(logs.criadoEm), desc(logs.id)).limit(POR_PAGINA + 1).offset((pagina - 1) * POR_PAGINA);
  const urlPagina = (numero: number) => `/admin/auditoria?${new URLSearchParams({
    empresa: empresas.includes(empresaId) ? String(empresaId) : "", modulo, de, ate, pagina: String(numero),
  })}`;

  return <div className="space-y-4">
    <PageHeader title="Logs de auditoria" description="Consulte quem fez cada alteração, quando ocorreu e quais valores mudaram." />
    <Card className="p-3">
      <form className="flex flex-wrap items-end gap-3">
        <label className="text-xs">Empresa
          <Select name="empresa" defaultValue={empresas.includes(empresaId) ? String(empresaId) : ""}>
            <option value="">Todas as autorizadas</option>
            {user.empresas.map((empresa) => <option key={empresa.id} value={empresa.id}>{empresa.codigo} · {empresa.nomeFantasia}</option>)}
          </Select>
        </label>
        <label className="text-xs">Módulo<Input name="modulo" defaultValue={modulo} maxLength={80} placeholder="Ex.: caixa" /></label>
        <label className="text-xs">De<Input type="date" name="de" defaultValue={de} /></label>
        <label className="text-xs">Até<Input type="date" name="ate" defaultValue={ate} /></label>
        <Button type="submit" size="sm">Filtrar</Button>
      </form>
    </Card>
    <Card className="divide-y divide-border">
      {!registros.length && <p className="p-5 text-sm text-muted-foreground">Nenhum registro encontrado nesta página.</p>}
      {registros.slice(0, POR_PAGINA).map(({ log, usuario, empresa }) => <details className="p-3 text-sm" key={log.id}>
        <summary className="cursor-pointer break-words">
          <strong>{log.acao.replaceAll("_", " ")}</strong> · {log.modulo} · {usuario ?? "Sistema"} · {formatDateTimeBR(log.criadoEm)}
          {empresa && <span> · {empresa}</span>}
        </summary>
        <div className="mt-3 space-y-2 text-xs">
          <p>Registro #{log.id}{log.entidade ? ` · ${log.entidade} ${log.entidadeId ?? ""}` : ""}</p>
          {log.justificativa && <p>Justificativa: {log.justificativa}</p>}
          {user.isAdmin && log.ip && <p>IP: {log.ip}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {[["Antes", log.valoresAntes], ["Depois", log.valoresDepois]].map(([rotulo, valores]) =>
              <div key={String(rotulo)} className="min-w-0 rounded-lg bg-muted p-2">
                <h3 className="font-semibold">{String(rotulo)}</h3>
                <pre className="whitespace-pre-wrap break-all">{valores ? JSON.stringify(valores, null, 2) : "—"}</pre>
              </div>)}
          </div>
        </div>
      </details>)}
    </Card>
    <nav aria-label="Páginas da auditoria" className="flex items-center gap-3 text-sm">
      {pagina > 1 && <Button asChild variant="outline" size="sm"><Link href={urlPagina(pagina - 1)}>Anterior</Link></Button>}
      <span>Página {pagina}</span>
      {registros.length > POR_PAGINA && <Button asChild variant="outline" size="sm"><Link href={urlPagina(pagina + 1)}>Próxima</Link></Button>}
    </nav>
  </div>;
}

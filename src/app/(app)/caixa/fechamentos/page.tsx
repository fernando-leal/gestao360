import { desc, eq, inArray, isNull, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { FechamentosClient, type FechamentoLista } from "./fechamentos-client";

export const metadata = { title: "Fechamentos" };

export default async function FechamentosPage() {
  const user = await requirePermission("fechamentos.ver");
  const { db } = await getDb();
  const ids = user.empresas.map((e) => e.id);
  const settings = await getSettings();

  const rows = ids.length
    ? await db
        .select({
          id: schema.fechamentos.id,
          empresaId: schema.fechamentos.empresaId,
          empresaNome: schema.empresas.nomeFantasia,
          empresaCodigo: schema.empresas.codigo,
          modulo: schema.fechamentos.modulo,
          tipo: schema.fechamentos.tipo,
          dataInicio: schema.fechamentos.dataInicio,
          dataFim: schema.fechamentos.dataFim,
          status: schema.fechamentos.status,
          justificativa: schema.fechamentos.justificativa,
          fechadoEm: schema.fechamentos.fechadoEm,
          reabertoEm: schema.fechamentos.reabertoEm,
          responsavel: schema.usuarios.nome,
        })
        .from(schema.fechamentos)
        .leftJoin(schema.empresas, eq(schema.empresas.id, schema.fechamentos.empresaId))
        .leftJoin(schema.usuarios, eq(schema.usuarios.id, schema.fechamentos.fechadoPor))
        .where(ids.length ? or(isNull(schema.fechamentos.empresaId), inArray(schema.fechamentos.empresaId, ids)) : isNull(schema.fechamentos.empresaId))
        .orderBy(desc(schema.fechamentos.criadoEm))
        .limit(200)
    : [];

  const fechamentos: FechamentoLista[] = rows.map((r) => ({
    id: r.id,
    empresaId: r.empresaId,
    empresaNome: r.empresaNome ?? null,
    empresaCodigo: r.empresaCodigo ?? null,
    modulo: r.modulo,
    tipo: r.tipo,
    dataInicio: r.dataInicio,
    dataFim: r.dataFim,
    status: r.status,
    justificativa: r.justificativa,
    fechadoEm: r.fechadoEm ? r.fechadoEm.toISOString() : null,
    reabertoEm: r.reabertoEm ? r.reabertoEm.toISOString() : null,
    responsavel: r.responsavel,
  }));

  const podeFechar =
    (hasPermission(user, "caixa.fechar") || hasPermission(user, "estoque.fechar")) && user.empresas.length > 0;
  const podeReabrir = hasPermission(user, "caixa.reabrir") || hasPermission(user, "estoque.reabrir");

  return (
    <div>
      <PageHeader
        title="Fechamentos"
        description="Controle de períodos fechados por módulo e empresa. Reaberturas exigem justificativa e ficam registradas em auditoria."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant={settings["fechamento.permitir_pendencias"] ? "warning" : "outline"}>
              {settings["fechamento.permitir_pendencias"] ? "Pendências permitidas" : "Sem pendências"}
            </Badge>
            <Badge variant={settings["fechamento.permitir_divergencias_abertas"] ? "warning" : "outline"}>
              {settings["fechamento.permitir_divergencias_abertas"] ? "Divergências abertas permitidas" : "Sem divergências abertas"}
            </Badge>
          </div>
        }
      />
      <FechamentosClient
        fechamentos={fechamentos}
        empresas={user.empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia }))}
        podeFechar={podeFechar}
        podeReabrir={podeReabrir}
      />
    </div>
  );
}

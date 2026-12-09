import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { EmpresasClient, type EmpresaLista } from "./empresas-client";

export const metadata = { title: "Empresas e lojas" };

export default async function EmpresasPage() {
  const user = await requirePermission("empresas.ver");
  const { db } = await getDb();
  const ids = user.empresas.map((e) => e.id);

  const empresasRows = ids.length
    ? await db.select().from(schema.empresas).where(inArray(schema.empresas.id, ids)).orderBy(schema.empresas.codigo)
    : [];

  const caixaCounts = ids.length
    ? await db
        .select({ empresaId: schema.livroCaixa.empresaId, total: sql<number>`count(*)::int` })
        .from(schema.livroCaixa)
        .where(inArray(schema.livroCaixa.empresaId, ids))
        .groupBy(schema.livroCaixa.empresaId)
    : [];
  const estoqueCounts = ids.length
    ? await db
        .select({ empresaId: schema.conferenciasEstoque.empresaId, total: sql<number>`count(*)::int` })
        .from(schema.conferenciasEstoque)
        .where(inArray(schema.conferenciasEstoque.empresaId, ids))
        .groupBy(schema.conferenciasEstoque.empresaId)
    : [];
  const abertas = ["identificada", "aguardando_analise", "aguardando_retorno", "em_tratamento", "justificada"] as const;
  const divCounts = ids.length
    ? await db
        .select({ empresaId: schema.divergencias.empresaId, total: sql<number>`count(*)::int` })
        .from(schema.divergencias)
        .where(and(inArray(schema.divergencias.empresaId, ids), inArray(schema.divergencias.situacao, abertas)))
        .groupBy(schema.divergencias.empresaId)
    : [];

  const calendarios = await db
    .select({ id: schema.calendarios.id, nome: schema.calendarios.nome })
    .from(schema.calendarios)
    .where(eq(schema.calendarios.ativo, true))
    .orderBy(schema.calendarios.nome);

  const caixaMap = new Map(caixaCounts.map((r) => [r.empresaId, r.total]));
  const estoqueMap = new Map(estoqueCounts.map((r) => [r.empresaId, r.total]));
  const divMap = new Map(divCounts.map((r) => [r.empresaId, r.total]));

  const empresas: EmpresaLista[] = empresasRows.map((e) => ({
    id: e.id,
    codigo: e.codigo,
    nomeFantasia: e.nomeFantasia,
    razaoSocial: e.razaoSocial,
    cnpj: e.cnpj,
    telefone: e.telefone,
    email: e.email,
    endereco: e.endereco,
    cidade: e.cidade,
    estado: e.estado,
    responsavelNome: e.responsavelNome,
    responsavelContato: e.responsavelContato,
    dataInicio: e.dataInicio,
    observacoes: e.observacoes,
    modulos: e.modulos ?? { caixa: true, estoque: true },
    calendarioId: e.calendarioId,
    empresaPaiId: e.empresaPaiId,
    ativo: e.ativo,
    caixaCount: caixaMap.get(e.id) ?? 0,
    estoqueCount: estoqueMap.get(e.id) ?? 0,
    abertas: divMap.get(e.id) ?? 0,
  }));

  const podeCriar = hasPermission(user, "empresas.criar");
  const podeEditar = hasPermission(user, "empresas.editar");
  const podeInativar = hasPermission(user, "empresas.inativar");

  return (
    <div>
      <PageHeader
        title="Empresas e lojas"
        description="Cadastro das unidades operacionais. Códigos podem ser não sequenciais; cada empresa possui escopo próprio de dados e permissões."
      />
      <EmpresasClient
        empresas={empresas}
        calendarios={calendarios}
        podeCriar={podeCriar}
        podeEditar={podeEditar}
        podeInativar={podeInativar}
      />
    </div>
  );
}

import { inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { ProdutosClient, type ProdutoLista } from "./produtos-client";

export const metadata = { title: "Produtos" };

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ busca?: string }> }) {
  const user = await requirePermission("produtos.ver");
  const { busca } = await searchParams;
  const buscaInicial = typeof busca === "string" ? busca.slice(0, 160) : "";
  const { db } = await getDb();
  const empresaIds = user.empresas.map((e) => e.id);

  const produtosRows = await db.select().from(schema.produtos).orderBy(schema.produtos.nome);

  const vinculos = empresaIds.length
    ? await db
        .select({ produtoId: schema.empresaProdutos.produtoId, empresaId: schema.empresaProdutos.empresaId })
        .from(schema.empresaProdutos)
        .where(inArray(schema.empresaProdutos.empresaId, empresaIds))
    : [];

  const conferencias = empresaIds.length
    ? await db
        .select({ produtoId: schema.conferenciasEstoque.produtoId, total: sql<number>`count(*)::int` })
        .from(schema.conferenciasEstoque)
        .where(inArray(schema.conferenciasEstoque.empresaId, empresaIds))
        .groupBy(schema.conferenciasEstoque.produtoId)
    : [];

  const vinculosMap = new Map<number, number[]>();
  for (const v of vinculos) {
    const atual = vinculosMap.get(v.produtoId) ?? [];
    if (!atual.includes(v.empresaId)) atual.push(v.empresaId);
    vinculosMap.set(v.produtoId, atual);
  }
  const confMap = new Map(conferencias.map((c) => [c.produtoId, c.total]));

  const produtos: ProdutoLista[] = produtosRows.map((p) => ({
    id: p.id,
    codigoInterno: p.codigoInterno,
    codigoExterno: p.codigoExterno,
    nome: p.nome,
    descricao: p.descricao,
    categoria: p.categoria,
    unidade: p.unidade,
    casasDecimais: p.casasDecimais,
    ativo: p.ativo,
    empresas: vinculosMap.get(p.id) ?? [],
    conferencias: confMap.get(p.id) ?? 0,
  }));

  return (
    <div>
      <PageHeader
        title="Produtos"
        description="Catálogo de produtos controlados no estoque. Cada produto pode ser replicado para as empresas autorizadas mantendo a mesma unidade de medida."
      />
      <ProdutosClient
        key={buscaInicial}
        buscaInicial={buscaInicial}
        produtos={produtos}
        empresas={user.empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia }))}
        podeCriar={hasPermission(user, "produtos.criar")}
        podeEditar={hasPermission(user, "produtos.editar")}
        podeInativar={hasPermission(user, "produtos.inativar")}
      />
    </div>
  );
}

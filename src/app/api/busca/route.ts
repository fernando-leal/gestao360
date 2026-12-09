import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { hasPermission, withApi } from "@/lib/auth";
import { navParaUsuario } from "@/lib/nav";

export async function GET(req: Request) {
  return withApi(req, null, async (user) => {
    const url = new URL(req.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    if (q.length < 2) return { grupos: [] };
    const termo = `%${q}%`;
    const ids = user.empresas.map((e) => e.id);
    const grupos: { grupo: string; itens: { titulo: string; descricao?: string; href: string }[] }[] = [];
    const { db } = await getDb();

    if (hasPermission(user, "empresas.ver")) {
      const empresas = await db
        .select({ id: schema.empresas.id, codigo: schema.empresas.codigo, nome: schema.empresas.nomeFantasia, cidade: schema.empresas.cidade })
        .from(schema.empresas)
        .where(and(inArray(schema.empresas.id, ids), or(ilike(schema.empresas.nomeFantasia, termo), ilike(schema.empresas.codigo, termo), ilike(schema.empresas.cnpj, termo))))
        .limit(5);
      if (empresas.length) {
        grupos.push({
          grupo: "Empresas",
          itens: empresas.map((e) => ({
            titulo: `${e.codigo} · ${e.nome}`,
            descricao: e.cidade ?? undefined,
            href: `/empresas/${e.id}`,
          })),
        });
      }
    }

    if (hasPermission(user, "produtos.ver")) {
      const produtos = await db
        .select({ id: schema.produtos.id, nome: schema.produtos.nome, codigo: schema.produtos.codigoInterno, unidade: schema.produtos.unidade })
        .from(schema.produtos)
        .where(or(ilike(schema.produtos.nome, termo), ilike(schema.produtos.codigoInterno, termo)))
        .limit(5);
      if (produtos.length) {
        grupos.push({
          grupo: "Produtos",
          itens: produtos.map((p) => ({ titulo: p.nome, descricao: `${p.codigo} · ${p.unidade}`, href: `/produtos?busca=${encodeURIComponent(p.codigo)}` })),
        });
      }
    }

    if (hasPermission(user, "caixa.ver")) {
      const registros = await db
        .select({
          id: schema.livroCaixa.id,
          data: schema.livroCaixa.data,
          empresa: schema.empresas.nomeFantasia,
          codigo: schema.empresas.codigo,
          empresaId: schema.empresas.id,
          resultado: schema.livroCaixa.resultado,
        })
        .from(schema.livroCaixa)
        .innerJoin(schema.empresas, eq(schema.empresas.id, schema.livroCaixa.empresaId))
        .where(and(inArray(schema.livroCaixa.empresaId, ids), or(ilike(schema.empresas.nomeFantasia, termo), ilike(schema.empresas.codigo, termo))))
        .orderBy(desc(schema.livroCaixa.data))
        .limit(5);
      if (registros.length) {
        grupos.push({
          grupo: "Registros",
          itens: registros.map((r) => ({
            titulo: `${r.codigo} · ${r.empresa}`,
            descricao: `Livro caixa de ${r.data.split("-").reverse().join("/")} · ${r.resultado.replaceAll("_", " ")}`,
            href: `/caixa/conferencia?data=${r.data}&empresa=${r.empresaId}`,
          })),
        });
      }
    }

    const paginas = navParaUsuario(user)
      .flatMap((g) => g.itens.flatMap((item) => (item.children ? item.children.map((c) => ({ titulo: c.label, href: c.href, categoria: g.categoria })) : item.href ? [{ titulo: item.label, href: item.href, categoria: g.categoria }] : [])))
      .filter((p) => p.titulo.toLowerCase().includes(q.toLowerCase()))
      .slice(0, 5);
    if (paginas.length) {
      grupos.push({
        grupo: "Páginas",
        itens: paginas.map((p) => ({ titulo: p.titulo, descricao: p.categoria, href: p.href })),
      });
    }

    return { grupos };
  });
}

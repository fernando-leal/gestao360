import { eq, sql } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { PERMISSOES_CATALOGO } from "@/lib/constants";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { PerfisClient, type PerfilLinha } from "./perfis-client";

export const metadata = { title: "Perfis de acesso" };

export default async function PerfisPage() {
  const user = await requirePermission("perfis.ver");
  const { db } = await getDb();

  const [perfis, vinculos, contagens] = await Promise.all([
    db.select().from(schema.perfis).orderBy(schema.perfis.sistema, schema.perfis.nome),
    db
      .select({ perfilId: schema.perfilPermissoes.perfilId, chave: schema.permissoes.chave })
      .from(schema.perfilPermissoes)
      .innerJoin(schema.permissoes, eq(schema.permissoes.id, schema.perfilPermissoes.permissaoId)),
    db
      .select({ perfilId: schema.usuarioPerfis.perfilId, total: sql<number>`count(*)::int` })
      .from(schema.usuarioPerfis)
      .groupBy(schema.usuarioPerfis.perfilId),
  ]);

  const chavesPorPerfil = new Map<number, string[]>();
  for (const v of vinculos) {
    const lista = chavesPorPerfil.get(v.perfilId) ?? [];
    lista.push(v.chave);
    chavesPorPerfil.set(v.perfilId, lista);
  }
  const usuariosPorPerfil = new Map(contagens.map((c) => [c.perfilId, c.total]));

  const linhas: PerfilLinha[] = perfis.map((p) => ({
    id: p.id,
    nome: p.nome,
    descricao: p.descricao,
    sistema: p.sistema,
    chaves: chavesPorPerfil.get(p.id) ?? [],
    usuarios: usuariosPorPerfil.get(p.id) ?? 0,
  }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Perfis de acesso"
        description="Defina o conjunto de permissões de cada perfil. As permissões são validadas no servidor e as empresas visíveis dependem do vínculo de cada usuário."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="gap-1"><ShieldCheck className="size-3" /> {linhas.length} perfil(is)</Badge>
            <Badge variant="info">{PERMISSOES_CATALOGO.length} permissões disponíveis</Badge>
          </div>
        }
      />
      <PerfisClient
        perfis={linhas}
        catalogo={PERMISSOES_CATALOGO.map((p) => ({ chave: p.chave, modulo: p.modulo, acao: p.acao, descricao: p.descricao }))}
        permissoesUsuario={user.permissoes}
        isAdmin={user.isAdmin}
        podeGerenciar={hasPermission(user, "perfis.gerenciar")}
      />
    </div>
  );
}

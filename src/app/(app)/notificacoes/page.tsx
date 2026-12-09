import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { NotificacoesClient, type NotificacaoItem } from "./notificacoes-client";

export const metadata = { title: "Notificações" };

export default async function NotificacoesPage() {
  const user = await requirePermission("notificacoes.ver");
  const { db } = await getDb();
  const rows = await db
    .select({
      id: schema.notificacoes.id,
      titulo: schema.notificacoes.titulo,
      mensagem: schema.notificacoes.mensagem,
      tipo: schema.notificacoes.tipo,
      link: schema.notificacoes.link,
      lidaEm: schema.notificacoes.lidaEm,
      criadoEm: schema.notificacoes.criadoEm,
      empresaNome: schema.empresas.nomeFantasia,
    })
    .from(schema.notificacoes)
    .leftJoin(schema.empresas, eq(schema.empresas.id, schema.notificacoes.empresaId))
    .where(eq(schema.notificacoes.usuarioId, user.id))
    .orderBy(desc(schema.notificacoes.criadoEm))
    .limit(200);

  const itens: NotificacaoItem[] = rows.map((n) => ({
    id: n.id,
    titulo: n.titulo,
    mensagem: n.mensagem,
    tipo: n.tipo,
    link: n.link,
    lidaEm: n.lidaEm ? n.lidaEm.toISOString() : null,
    criadoEm: n.criadoEm.toISOString(),
    empresaNome: n.empresaNome ?? null,
  }));

  return (
    <div>
      <PageHeader
        title="Notificações"
        description="Avisos de divergências, conferências, fechamentos e importações destinados ao seu usuário."
      />
      <NotificacoesClient itens={itens} />
    </div>
  );
}

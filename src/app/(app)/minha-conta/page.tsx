import Link from "next/link";
import { cookies } from "next/headers";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { SESSION_COOKIE, hashToken, requireUser } from "@/lib/auth";
import { formatDateTimeBR } from "@/lib/dates";
import { FormularioApi } from "@/components/formulario-api";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Minha conta" };

export default async function MinhaContaPage({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireUser();
  const seguranca = (await searchParams).aba === "seguranca";
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const { db } = await getDb();
  const sessoes = seguranca && token ? await db.select({
    id: schema.sessoes.id, atual: sql<boolean>`${schema.sessoes.tokenHash} = ${hashToken(token)}`,
    criadoEm: schema.sessoes.criadoEm, expiraEm: schema.sessoes.expiraEm, userAgent: schema.sessoes.userAgent,
  }).from(schema.sessoes).where(and(
    eq(schema.sessoes.usuarioId, user.id), isNull(schema.sessoes.revogadaEm), gt(schema.sessoes.expiraEm, new Date()),
  )).orderBy(desc(schema.sessoes.criadoEm)) : [];

  return <div className="max-w-3xl space-y-4">
    <PageHeader title="Minha conta" description="Atualize seus dados e gerencie suas sessões." />
    <nav aria-label="Minha conta" className="flex flex-wrap gap-2">
      <Button asChild variant={seguranca ? "outline" : "default"} size="sm"><Link href="/minha-conta">Dados pessoais</Link></Button>
      <Button asChild variant={seguranca ? "default" : "outline"} size="sm"><Link href="/minha-conta?aba=seguranca">Segurança e sessões</Link></Button>
    </nav>
    {seguranca ? <>
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Alterar senha</h2>
        <FormularioApi url="/api/auth/alterar-senha" method="POST" rotulo="Alterar senha">
          <label className="block space-y-1 text-sm">Senha atual
            <Input type="password" name="senhaAtual" autoComplete="current-password" required />
          </label>
          <label className="block space-y-1 text-sm">Nova senha
            <Input type="password" name="novaSenha" autoComplete="new-password" required />
          </label>
          <label className="block space-y-1 text-sm">Confirme a nova senha
            <Input type="password" name="confirmacao" autoComplete="new-password" required />
          </label>
        </FormularioApi>
      </Card>
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Sessões ativas</h2>
        <ul className="divide-y divide-border">
          {sessoes.map((sessao) => <li key={sessao.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div className="min-w-0 break-words">
              {sessao.atual && <Badge variant="success">Sessão atual</Badge>}
              <p>Iniciada em {formatDateTimeBR(sessao.criadoEm)} · Expira em {formatDateTimeBR(sessao.expiraEm)}</p>
              <p className="text-xs text-muted-foreground">{sessao.userAgent ?? "Dispositivo não identificado"}</p>
            </div>
            {!sessao.atual && <FormularioApi url="/api/minha-conta" method="DELETE" rotulo="Encerrar sessão">
              <input type="hidden" name="sessaoId" value={sessao.id} />
            </FormularioApi>}
          </li>)}
        </ul>
        {sessoes.some((sessao) => !sessao.atual) && <FormularioApi url="/api/minha-conta" method="DELETE" rotulo="Encerrar todas as outras sessões">
          <input type="hidden" name="sessaoId" value="outras" />
        </FormularioApi>}
      </Card>
    </> : <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Dados pessoais</h2>
      <FormularioApi url="/api/minha-conta" method="PATCH" rotulo="Salvar dados">
        <label className="block space-y-1 text-sm">Nome<Input name="nome" required minLength={2} maxLength={120} defaultValue={user.nome} /></label>
        <label className="block space-y-1 text-sm">E-mail<Input type="email" readOnly value={user.email} /></label>
        <label className="block space-y-1 text-sm">Telefone<Input type="tel" name="telefone" maxLength={40} defaultValue={user.telefone ?? ""} /></label>
      </FormularioApi>
      <div className="flex flex-wrap gap-2">{user.perfis.map((perfil) => <Badge key={perfil.id} variant="outline">{perfil.nome}</Badge>)}</div>
    </Card>}
  </div>;
}

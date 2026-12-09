import { eq } from "drizzle-orm";
import { Users } from "lucide-react";
import { getDb, schema } from "@/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { UsuariosClient, type UsuarioLinha, type PerfilOpcao, type EmpresaOpcao } from "./usuarios-client";

export const metadata = { title: "Usuários" };

export default async function UsuariosPage() {
  const user = await requirePermission("usuarios.ver");
  const { db } = await getDb();

  const [usuarios, vinculosPerfis, vinculosEmpresas, perfis, empresas] = await Promise.all([
    db
      .select({
        id: schema.usuarios.id,
        nome: schema.usuarios.nome,
        email: schema.usuarios.email,
        telefone: schema.usuarios.telefone,
        ativo: schema.usuarios.ativo,
        todasEmpresas: schema.usuarios.todasEmpresas,
        temSenha: schema.usuarios.senhaHash,
        ultimoAcessoEm: schema.usuarios.ultimoAcessoEm,
        criadoEm: schema.usuarios.criadoEm,
        convitePendente: schema.usuarios.conviteTokenHash,
      })
      .from(schema.usuarios)
      .orderBy(schema.usuarios.nome),
    db
      .select({ usuarioId: schema.usuarioPerfis.usuarioId, perfilId: schema.perfis.id, perfilNome: schema.perfis.nome })
      .from(schema.usuarioPerfis)
      .innerJoin(schema.perfis, eq(schema.perfis.id, schema.usuarioPerfis.perfilId)),
    db
      .select({ usuarioId: schema.usuarioEmpresas.usuarioId, empresaId: schema.empresas.id, codigo: schema.empresas.codigo, nome: schema.empresas.nomeFantasia })
      .from(schema.usuarioEmpresas)
      .innerJoin(schema.empresas, eq(schema.empresas.id, schema.usuarioEmpresas.empresaId)),
    db.select({ id: schema.perfis.id, nome: schema.perfis.nome, descricao: schema.perfis.descricao }).from(schema.perfis).orderBy(schema.perfis.nome),
    user.isAdmin
      ? db.select({ id: schema.empresas.id, codigo: schema.empresas.codigo, nomeFantasia: schema.empresas.nomeFantasia, ativo: schema.empresas.ativo }).from(schema.empresas).orderBy(schema.empresas.codigo)
      : Promise.resolve(
          user.empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia, ativo: e.ativo })),
        ),
  ]);

  const perfisPorUsuario = new Map<number, { id: number; nome: string }[]>();
  for (const v of vinculosPerfis) {
    const lista = perfisPorUsuario.get(v.usuarioId) ?? [];
    lista.push({ id: v.perfilId, nome: v.perfilNome });
    perfisPorUsuario.set(v.usuarioId, lista);
  }
  const empresasPorUsuario = new Map<number, { id: number; codigo: string; nome: string }[]>();
  for (const v of vinculosEmpresas) {
    const lista = empresasPorUsuario.get(v.usuarioId) ?? [];
    lista.push({ id: v.empresaId, codigo: v.codigo, nome: v.nome });
    empresasPorUsuario.set(v.usuarioId, lista);
  }

  const linhas: UsuarioLinha[] = usuarios.map((u) => ({
    id: u.id,
    nome: u.nome,
    email: u.email,
    telefone: u.telefone,
    ativo: u.ativo,
    todasEmpresas: u.todasEmpresas,
    temSenha: !!u.temSenha,
    convitePendente: !!u.convitePendente,
    ultimoAcessoEm: u.ultimoAcessoEm ? u.ultimoAcessoEm.toISOString() : null,
    criadoEm: u.criadoEm.toISOString(),
    perfis: perfisPorUsuario.get(u.id) ?? [],
    empresas: empresasPorUsuario.get(u.id) ?? [],
  }));

  const opcoesPerfis: PerfilOpcao[] = perfis.map((p) => ({ id: p.id, nome: p.nome, descricao: p.descricao }));
  const opcoesEmpresas: EmpresaOpcao[] = empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia, ativo: e.ativo }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Usuários"
        description="Gerencie acessos, perfis e o escopo de empresas de cada usuário. Convites e redefinições de senha são enviados por e-mail e auditados."
        badge={
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="gap-1"><Users className="size-3" /> {linhas.length} usuário(s)</Badge>
            <Badge variant="success">{linhas.filter((l) => l.ativo).length} ativo(s)</Badge>
            {linhas.some((l) => !l.ativo) ? <Badge variant="secondary">{linhas.filter((l) => !l.ativo).length} inativo(s)</Badge> : null}
          </div>
        }
      />
      <UsuariosClient
        linhas={linhas}
        perfis={opcoesPerfis}
        empresas={opcoesEmpresas}
        usuarioAtualId={user.id}
        podeGerenciar={hasPermission(user, "usuarios.gerenciar")}
      />
    </div>
  );
}

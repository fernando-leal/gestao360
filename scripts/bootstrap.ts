import bcrypt from "bcryptjs";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { getDb, schema } from "../src/db";
import { PERFIS_PADRAO, PERMISSOES_CATALOGO } from "../src/lib/constants";
import { SETTINGS_DEFAULTS } from "../src/lib/settings";

async function main() {
  const credenciais = z.object({
    BOOTSTRAP_ADMIN_NOME: z.string().trim().min(2).max(120),
    BOOTSTRAP_ADMIN_EMAIL: z.string().trim().email().max(160).transform((email) => email.toLowerCase()),
    BOOTSTRAP_ADMIN_SENHA: z.string().min(14).refine((senha) => Buffer.byteLength(senha) <= 72),
  }).safeParse(process.env);
  if (!credenciais.success) throw new Error("Informe nome, e-mail e senha inicial (14 caracteres ou mais, até 72 bytes).");
  const { BOOTSTRAP_ADMIN_NOME: nome, BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_SENHA: senha } = credenciais.data;
  const senhaHash = await bcrypt.hash(senha, 12);
  const { db, client } = await getDb();
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE ${schema.usuarios} IN SHARE ROW EXCLUSIVE MODE`);
      if ((await tx.select({ id: schema.usuarios.id }).from(schema.usuarios).limit(1)).length) {
        throw new Error("O banco já possui usuários. A inicialização só é executada em banco novo.");
      }
      await tx.insert(schema.permissoes).values([...PERMISSOES_CATALOGO]).onConflictDoNothing();
      const permissoes = await tx.select().from(schema.permissoes);
      let administradorId: number | undefined;
      for (const [perfilNome, chaves] of Object.entries(PERFIS_PADRAO)) {
        const [perfil] = await tx.insert(schema.perfis).values({ nome: perfilNome, sistema: true }).returning({ id: schema.perfis.id });
        await tx.insert(schema.perfilPermissoes).values(permissoes
          .filter((permissao) => chaves.includes(permissao.chave))
          .map((permissao) => ({ perfilId: perfil.id, permissaoId: permissao.id })));
        if (perfilNome === "Administrador") administradorId = perfil.id;
      }
      if (!administradorId) throw new Error("Perfil Administrador ausente no catálogo.");
      const [usuario] = await tx.insert(schema.usuarios).values({
        nome, email, senhaHash, todasEmpresas: true, emailVerificadoEm: new Date(),
      }).returning({ id: schema.usuarios.id });
      await tx.insert(schema.usuarioPerfis).values({ usuarioId: usuario.id, perfilId: administradorId });
      await tx.insert(schema.calendarios).values({
        nome: "Calendário operacional padrão", padrao: true, diasSemana: SETTINGS_DEFAULTS["calendario.dias_operacionais"],
      });
      await tx.insert(schema.logsAuditoria).values({
        usuarioId: usuario.id, modulo: "sistema", acao: "sistema_inicializado",
      });
    });
    console.log("Administrador e calendário padrão criados.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Não foi possível inicializar o banco.");
  process.exitCode = 1;
});

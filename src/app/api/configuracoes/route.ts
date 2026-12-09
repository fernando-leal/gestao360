import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { configuracoesSchema } from "@/lib/configuracoes-editaveis";
import { SETTINGS_DEFAULTS } from "@/lib/settings";

export async function PUT(req: Request) {
  return withApi(req, "configuracoes.gerenciar", async (user) => {
    const parsed = configuracoesSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new ApiError(400, "Confira os valores das configurações.");
    const { db } = await getDb();
    await db.transaction(async (tx) => {
      await tx.execute(sql`LOCK TABLE ${schema.configuracoes} IN SHARE ROW EXCLUSIVE MODE`);
      const anteriores = await tx.select().from(schema.configuracoes);
      const porChave = new Map(anteriores.map((item) => [item.chave, item.valor]));
      const alteracoes = Object.entries(parsed.data).filter(([chave, valor]) =>
        JSON.stringify(valor) !== JSON.stringify(porChave.get(chave) ?? SETTINGS_DEFAULTS[chave as keyof typeof SETTINGS_DEFAULTS]),
      );
      if (!alteracoes.length) return;
      await tx.insert(schema.configuracoes).values(alteracoes.map(([chave, valor]) => ({
        chave, valor, atualizadoPor: user.id,
      }))).onConflictDoUpdate({
        target: schema.configuracoes.chave,
        set: { valor: sql`excluded.valor`, atualizadoPor: user.id, atualizadoEm: new Date() },
      });
      await tx.insert(schema.logsAuditoria).values({
        usuarioId: user.id,
        modulo: "configurações",
        acao: "configuracoes_atualizadas",
        entidade: "configuracoes",
        ip: getRequestIp(req),
        valoresAntes: Object.fromEntries(alteracoes.map(([chave]) => [
          chave, porChave.get(chave) ?? SETTINGS_DEFAULTS[chave as keyof typeof SETTINGS_DEFAULTS],
        ])),
        valoresDepois: Object.fromEntries(alteracoes),
      });
    });
    return { ok: true };
  });
}

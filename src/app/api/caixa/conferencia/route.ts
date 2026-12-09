import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, getRequestIp, hasPermission, withApi } from "@/lib/auth";
import { isDateISO } from "@/lib/dates";
import { auditar } from "@/lib/audit";
import { verificarPeriodoAberto } from "@/lib/services/fechamentos";

const bodySchema = z.object({
  data: z.string(),
  empresaId: z.number().int(),
  acao: z.enum(["aprovar", "reabrir"]),
  justificativa: z.string().trim().max(1000).nullable().optional(),
});

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.");
    const { data, empresaId, acao, justificativa } = parsed.data;
    if (!hasPermission(user, acao === "aprovar" ? "caixa.aprovar" : "caixa.reabrir")) {
      throw new ApiError(403, "Seu perfil não permite esta ação.");
    }
    if (acao === "reabrir" && (justificativa?.length ?? 0) < 5) throw new ApiError(400, "Informe a justificativa da reabertura.");
    if (!isDateISO(data)) throw new ApiError(400, "Data inválida.");
    if (!user.empresas.some((e) => e.id === empresaId)) throw new ApiError(403, "Empresa não autorizada.");

    const { db } = await getDb();
    return db.transaction(async (tx) => {
      await verificarPeriodoAberto(tx, empresaId, "caixa", data);
      const [registro] = await tx.select().from(schema.livroCaixa)
        .where(and(eq(schema.livroCaixa.empresaId, empresaId), eq(schema.livroCaixa.data, data)))
        .limit(1);
      if (!registro) throw new ApiError(404, "Lançamento não encontrado para esta empresa e data.");
      if (acao === "aprovar" && registro.resultado === "pendente") {
        throw new ApiError(400, "Não é possível aprovar uma conferência pendente. Preencha os campos obrigatórios.");
      }
      if (acao === "reabrir" && registro.situacaoOperacional !== "concluido") throw new ApiError(409, "Somente conferências aprovadas podem ser reabertas.");
      if (acao === "aprovar" && registro.situacaoOperacional === "concluido") throw new ApiError(409, "Conferência já aprovada.");

      const novaSituacao = acao === "aprovar" ? "concluido" : "reaberto";
      const [atualizado] = await tx.update(schema.livroCaixa)
        .set({ situacaoOperacional: novaSituacao, atualizadoPor: user.id, atualizadoEm: new Date(), versao: registro.versao + 1 })
        .where(and(eq(schema.livroCaixa.id, registro.id), eq(schema.livroCaixa.versao, registro.versao)))
        .returning();
      if (!atualizado) throw new ApiError(409, "Registro alterado por outro usuário. Recarregue a tela.");

      await tx.update(schema.conferenciasPrevistas).set({ concluidaEm: acao === "aprovar" ? new Date() : null })
        .where(and(eq(schema.conferenciasPrevistas.empresaId, empresaId), eq(schema.conferenciasPrevistas.modulo, "caixa"), eq(schema.conferenciasPrevistas.data, data)));

      await auditar({
        usuarioId: user.id,
        empresaId,
        modulo: "livro caixa",
        acao: acao === "aprovar" ? "conferencia_aprovada" : "conferencia_reaberta",
        entidade: "livro_caixa",
        entidadeId: registro.id,
        valoresAntes: { situacaoOperacional: registro.situacaoOperacional, versao: registro.versao },
        valoresDepois: { situacaoOperacional: novaSituacao, versao: atualizado.versao },
        justificativa: justificativa ?? null,
        ip: getRequestIp(req),
      }, tx);
      return { ok: true, registro: atualizado };
    });
  });
}

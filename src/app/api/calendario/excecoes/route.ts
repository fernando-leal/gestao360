import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, getRequestIp, withApi } from "@/lib/auth";
import { isDateISO } from "@/lib/dates";
import { auditar } from "@/lib/audit";
import { calendarioDaEmpresa } from "@/lib/calendar";

const bodySchema = z.object({
  calendarioId: z.number().int().positive(),
  empresaId: z.number().int().positive().nullable().optional(),
  data: z.string(),
  tipo: z.enum(["feriado", "sem_expediente", "suspensao", "extraordinaria"]),
  descricao: z.string().trim().max(500).nullable().optional(),
});

export async function POST(req: Request) {
  return withApi(req, "calendario.gerenciar", async (user) => {
    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");
    const { calendarioId, empresaId, data, tipo, descricao } = parsed.data;
    if (!isDateISO(data)) throw new ApiError(400, "Data inválida.");
    if (empresaId && !user.empresas.some((e) => e.id === empresaId)) throw new ApiError(403, "Empresa não autorizada.");
    if (!empresaId && !user.isAdmin && !user.todasEmpresas) throw new ApiError(403, "O escopo global exige acesso a todas as empresas.");
    if (empresaId && (await calendarioDaEmpresa(empresaId))?.id !== calendarioId) throw new ApiError(400, "Este não é o calendário da empresa.");
    const { db } = await getDb();
    const cal = await db.select({ id: schema.calendarios.id }).from(schema.calendarios).where(eq(schema.calendarios.id, calendarioId)).limit(1);
    if (!cal[0]) throw new ApiError(404, "Calendário não encontrado.");

    const [criada] = await db
      .insert(schema.excecoesCalendario)
      .values({
        calendarioId,
        empresaId: empresaId ?? null,
        data,
        tipo,
        descricao: descricao?.trim() || null,
        criadoPor: user.id,
      })
      .returning();

    await auditar({
      usuarioId: user.id,
      empresaId: empresaId ?? null,
      modulo: "calendário",
      acao: "excecao_criada",
      entidade: "excecao_calendario",
      entidadeId: criada.id,
      valoresDepois: criada as unknown as Record<string, unknown>,
      ip: getRequestIp(req),
    });
    return { ok: true, excecao: criada };
  });
}

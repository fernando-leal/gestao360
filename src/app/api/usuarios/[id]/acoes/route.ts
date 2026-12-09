import { z } from "zod";
import { ApiError, withApi } from "@/lib/auth";
import { definirSenhaTemporaria, gerarLinkRedefinicao, reenviarConvite } from "@/lib/services/usuarios";

const bodySchema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("reenviar_convite") }),
  z.object({ acao: z.literal("gerar_link_redefinicao") }),
  z.object({ acao: z.literal("definir_senha"), senha: z.string().min(8, "A senha deve ter ao menos 8 caracteres.").max(72) }),
]);

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return withApi(req, "usuarios.gerenciar", async (user) => {
    const { id } = await params;
    const usuarioId = Number(id);
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) throw new ApiError(404, "Usuário não encontrado.");
    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos.");

    if (parsed.data.acao === "reenviar_convite") {
      const resultado = await reenviarConvite(user, usuarioId);
      return { ok: true, ...resultado };
    }
    if (parsed.data.acao === "gerar_link_redefinicao") {
      const resultado = await gerarLinkRedefinicao(user, usuarioId);
      return { ok: true, ...resultado };
    }
    const resultado = await definirSenhaTemporaria(user, usuarioId, parsed.data.senha);
    return resultado;
  });
}

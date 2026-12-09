import { cookies } from "next/headers";
import { getAuthUser, SESSION_COOKIE, encerrarSessaoAtual } from "@/lib/auth";
import { auditar } from "@/lib/audit";

export async function POST() {
  const user = await getAuthUser();
  await encerrarSessaoAtual();
  if (user) {
    await auditar({ usuarioId: user.id, modulo: "autenticação", acao: "logout", entidade: "usuario", entidadeId: user.id });
  }
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete("g360_empresa");
  return Response.json({ ok: true });
}

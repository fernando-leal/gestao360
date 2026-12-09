import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { contarNaoLidas } from "@/lib/notifications";
import { navParaUsuario } from "@/lib/nav";
import { AppShell } from "@/components/app-shell/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const settings = await getSettings();
  const unread = await contarNaoLidas(user.id);
  const cookieStore = await cookies();
  const initialTheme: "light" | "dark" = cookieStore.get("g360_tema")?.value === "dark" ? "dark" : "light";
  const nav = navParaUsuario(user);

  return (
    <AppShell
      nav={nav}
      user={{ nome: user.nome, email: user.email, perfis: user.perfis.map((p) => p.nome) }}
      empresas={user.empresas.map((e) => ({ id: e.id, codigo: e.codigo, nomeFantasia: e.nomeFantasia, ativo: e.ativo }))}
      empresaSelecionadaId={user.empresaSelecionadaId}
      unread={unread}
      sistemaNome={settings["sistema.nome"]}
      initialTheme={initialTheme}
      demo={process.env.NODE_ENV !== "production"}
    >
      {children}
    </AppShell>
  );
}

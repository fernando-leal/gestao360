"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function PasswordForm({
  token,
  modo,
}: {
  token: string;
  modo: "redefinir" | "ativar";
}) {
  const [senha, setSenha] = React.useState("");
  const [confirmacao, setConfirmacao] = React.useState("");
  const [mostrar, setMostrar] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [carregando, setCarregando] = React.useState(false);
  const [concluido, setConcluido] = React.useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    if (senha !== confirmacao) {
      setErro("As senhas não coincidem.");
      return;
    }
    setCarregando(true);
    try {
      const res = await fetch(modo === "redefinir" ? "/api/auth/reset" : "/api/auth/ativar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, senha, confirmacao }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível concluir.");
        return;
      }
      setConcluido(true);
    } catch {
      setErro("Falha de conexão. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  if (concluido) {
    return (
      <div>
        <div className="mb-5 flex size-11 items-center justify-center rounded-xl bg-success-soft text-success">
          <CheckCircle2 className="size-5" />
        </div>
        <h1 className="text-xl font-semibold text-foreground">
          {modo === "redefinir" ? "Senha redefinida" : "Acesso ativado"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {modo === "redefinir"
            ? "Sua senha foi atualizada e todas as sessões anteriores foram encerradas."
            : "Sua conta foi ativada e o e-mail confirmado. Bem-vindo ao Gestão360."}
        </p>
        <Button asChild className="mt-6 w-full">
          <Link href="/login">Entrar na plataforma</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        {modo === "redefinir" ? "Criar nova senha" : "Ativar seu acesso"}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {modo === "redefinir"
          ? "Defina uma nova senha para sua conta. O link atual será invalidado após o uso."
          : "Confirme seu e-mail definindo uma senha de acesso. O convite é de uso único."}
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Field label="Nova senha" required hint="Mínimo de 8 caracteres, com maiúscula, minúscula e número.">
          <div className="relative">
            <Input
              type={mostrar ? "text" : "password"}
              autoComplete="new-password"
              className="h-10 pr-10"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              autoFocus
            />
            <button
              type="button"
              onClick={() => setMostrar((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Mostrar ou ocultar senha"
            >
              {mostrar ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <Field label="Confirmar nova senha" required>
          <Input
            type={mostrar ? "text" : "password"}
            autoComplete="new-password"
            className="h-10"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            required
          />
        </Field>
        {erro ? (
          <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{erro}</div>
        ) : null}
        <Button type="submit" className="h-10 w-full" disabled={carregando}>
          {carregando ? <Loader2 className="animate-spin" /> : null}
          {carregando ? "Salvando..." : modo === "redefinir" ? "Redefinir senha" : "Ativar acesso"}
        </Button>
      </form>
    </div>
  );
}

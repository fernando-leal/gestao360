"use client";

import * as React from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = React.useState("");
  const [senha, setSenha] = React.useState("");
  const [mostrar, setMostrar] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [carregando, setCarregando] = React.useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha, next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível entrar.");
        return;
      }
      toast.success("Acesso autorizado. Carregando sua operação...");
      window.location.href = data.redirect ?? "/dashboard";
    } catch {
      setErro("Falha de conexão. Verifique sua rede e tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div>
      <div className="mb-7">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">Acesso à plataforma</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Bem-vindo ao Gestão360</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Entre com suas credenciais corporativas para acompanhar a operação das suas empresas.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="E-mail" htmlFor="login-email" required>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="login-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              placeholder="seu.nome@empresa.com.br"
              className="h-10 pl-9"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>
        </Field>
        <Field label="Senha" htmlFor="login-senha" required>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="login-senha"
              type={mostrar ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Digite sua senha"
              className="h-10 pl-9 pr-10"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
            />
            <button
              type="button"
              onClick={() => setMostrar((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
            >
              {mostrar ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>

        <div className="flex justify-end">
          <Link href="/esqueci-senha" className="text-xs font-medium text-primary hover:underline">
            Esqueci minha senha
          </Link>
        </div>

        {erro ? (
          <div role="alert" className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-xs font-medium text-danger">
            {erro}
          </div>
        ) : null}

        <Button type="submit" className="h-10 w-full" disabled={carregando}>
          {carregando ? <Loader2 className="animate-spin" /> : null}
          {carregando ? "Verificando acesso..." : "Entrar na plataforma"}
        </Button>
      </form>

      <p className="mt-5 text-center text-[11px] leading-relaxed text-muted-foreground">
        Ao acessar, você concorda com as políticas de uso e tratamento de dados da organização.
        <br />Acesso monitorado e registrado em auditoria.
      </p>

    </div>
  );
}

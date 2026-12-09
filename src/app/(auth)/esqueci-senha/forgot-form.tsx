"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

export function ForgotForm({ demo }: { demo: boolean }) {
  const [email, setEmail] = React.useState("");
  const [carregando, setCarregando] = React.useState(false);
  const [mensagem, setMensagem] = React.useState<string | null>(null);
  const [devLink, setDevLink] = React.useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setCarregando(true);
    try {
      const res = await fetch("/api/auth/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      setMensagem(
        data.mensagem ?? "Se o e-mail informado estiver cadastrado, você receberá as instruções para redefinir sua senha.",
      );
      if (demo && data.devLink) setDevLink(data.devLink);
    } catch {
      setMensagem("Não foi possível processar a solicitação agora. Tente novamente em instantes.");
    } finally {
      setCarregando(false);
    }
  }

  if (mensagem) {
    return (
      <div>
        <div className="mb-5 flex size-11 items-center justify-center rounded-xl bg-success-soft text-success">
          <MailCheck className="size-5" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Verifique seu e-mail</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mensagem}</p>
        {devLink ? (
          <div className="mt-5 rounded-lg border border-dashed border-border bg-muted/50 p-3 text-xs">
            <p className="mb-1 font-medium text-foreground">Ambiente de desenvolvimento — link gerado:</p>
            <Link href={devLink} className="break-all text-primary hover:underline">
              {devLink}
            </Link>
          </div>
        ) : null}
        <div className="mt-6 flex flex-col gap-2">
          <Button asChild>
            <Link href="/login">Voltar para o login</Link>
          </Button>
          <Button variant="ghost" onClick={() => { setMensagem(null); setDevLink(null); }}>
            Solicitar novamente
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link href="/login" className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> Voltar ao login
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">Recuperar senha</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        Informe o e-mail cadastrado. Enviaremos um link seguro, válido por 30 minutos e de uso único.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Field label="E-mail" required>
          <Input
            type="email"
            autoComplete="username"
            placeholder="seu.nome@empresa.com.br"
            className="h-10"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
          />
        </Field>
        <Button type="submit" className="h-10 w-full" disabled={carregando}>
          {carregando ? <Loader2 className="animate-spin" /> : null}
          {carregando ? "Enviando..." : "Enviar link de recuperação"}
        </Button>
      </form>
      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        Por segurança, não informamos se o e-mail existe na base. Nenhuma senha é enviada por e-mail.
      </p>
    </div>
  );
}

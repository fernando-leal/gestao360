"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function FormularioApi({ url, method, children, rotulo, tipos, desabilitado }: {
  url: string;
  method: "PUT" | "PATCH" | "POST" | "DELETE";
  children?: ReactNode;
  rotulo: string;
  tipos?: Record<string, "booleano" | "numero" | "lista">;
  desabilitado?: boolean;
}) {
  const router = useRouter();
  const [salvando, setSalvando] = useState(false);

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (desabilitado || salvando) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    const dados: Record<string, unknown> = Object.fromEntries(formData);
    for (const [chave, tipo] of Object.entries(tipos ?? {})) {
      if (tipo === "booleano") dados[chave] = formData.has(chave);
      if (tipo === "numero") dados[chave] = Number(formData.get(chave));
      if (tipo === "lista") dados[chave] = formData.getAll(chave);
    }
    setSalvando(true);
    try {
      const resposta = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      const resultado = await resposta.json();
      if (!resposta.ok) {
        toast.error(resultado.erro ?? "Não foi possível concluir a ação.");
        return;
      }
      if (form.querySelector('input[type="password"]')) form.reset();
      toast.success("Alteração concluída.");
      router.refresh();
    } catch {
      toast.error("Não foi possível concluir a ação. Confira a conexão.");
    } finally {
      setSalvando(false);
    }
  }

  return <form onSubmit={enviar}>
    <fieldset disabled={desabilitado || salvando} className="space-y-4">
      {children}
      {!desabilitado && <Button type="submit" size="sm">{salvando ? "Aguarde…" : rotulo}</Button>}
    </fieldset>
  </form>;
}

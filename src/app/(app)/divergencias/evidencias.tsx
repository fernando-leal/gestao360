"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTimeBR } from "@/lib/dates";

type Anexo = { id: number; nome: string; criadoEm: string };

export function Evidencias({ id, podeAnexar }: { id: number; podeAnexar: boolean }) {
  const [itens, setItens] = useState<Anexo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const url = `/api/divergencias/${id}/anexos`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal }).then(async (resposta) => {
      if (!resposta.ok) throw new Error();
      const { itens } = await resposta.json();
      setItens(itens);
    }).catch(() => {
      if (!controller.signal.aborted) setErro("Não foi possível consultar os anexos.");
    }).finally(() => {
      if (!controller.signal.aborted) setCarregando(false);
    });
    return () => controller.abort();
  }, [url]);

  async function anexar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setEnviando(true);
    try {
      const resposta = await fetch(url, { method: "POST", body: new FormData(form) });
      const json = await resposta.json();
      if (!resposta.ok) {
        toast.error(json.erro ?? "Não foi possível anexar a evidência.");
        return;
      }
      setItens((itens) => [json.anexo, ...itens]);
      form.reset();
      toast.success("Evidência anexada.");
    } catch {
      toast.error("Não foi possível anexar a evidência.");
    } finally {
      setEnviando(false);
    }
  }

  return <section className="space-y-2 border-t border-border pt-3 text-xs">
    <h3 className="font-semibold">Evidências</h3>
    {carregando && <p>Carregando anexos…</p>}
    {erro && <p role="alert">{erro}</p>}
    {!carregando && !erro && !itens.length && <p className="text-muted-foreground">Nenhuma evidência anexada.</p>}
    <ul className="space-y-1">
      {itens.map((item) => <li key={item.id} className="flex flex-wrap gap-2">
        <a className="break-all text-primary underline" href={`${url}?download=${item.id}`} download>{item.nome}</a>
        <span className="text-muted-foreground">{formatDateTimeBR(item.criadoEm)}</span>
      </li>)}
    </ul>
    {podeAnexar && <form onSubmit={anexar} className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1">Arquivo PDF ou imagem
        <Input name="arquivo" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" required />
      </label>
      <Button type="submit" size="sm" disabled={enviando || carregando}>{enviando ? "Enviando…" : "Anexar"}</Button>
    </form>}
  </section>;
}

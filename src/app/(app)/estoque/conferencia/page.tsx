import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { hasAnyPermission, requireUser } from "@/lib/auth";
import { carregarGridEstoque } from "@/lib/services/estoque";
import { getSettings } from "@/lib/settings";
import { addDaysISO, formatDateBR, isDateISO, todayISO, weekdayLabel } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EstoqueWorkspace, type EmpresaGrid } from "./estoque-workspace";

export const metadata = { title: "Conferência de estoque" };

export default async function EstoqueConferenciaPage({
  searchParams,
}: {
  searchParams: Promise<{ data?: string; empresa?: string }>;
}) {
  const user = await requireUser();
  if (!hasAnyPermission(user, ["estoque.lancar", "estoque.editar", "estoque.ver"])) redirect("/sem-acesso");
  const params = await searchParams;
  const data = isDateISO(params.data) ? params.data : todayISO();
  const empresaFiltro = Number(params.empresa) || null;
  const [grids, settings] = await Promise.all([carregarGridEstoque(user, data, empresaFiltro), getSettings()]);

  const empresas: EmpresaGrid[] = grids.map((e) => ({
    empresaId: e.empresaId,
    codigo: e.codigo,
    nomeFantasia: e.nomeFantasia,
    ativo: e.ativo,
    produtos: e.produtos.map((p) => ({
      produtoId: p.produtoId,
      codigoInterno: p.codigoInterno,
      nome: p.nome,
      unidade: p.unidade,
      casasDecimais: p.casasDecimais,
      registro: p.registro
        ? {
            id: p.registro.id,
            versao: p.registro.versao,
            estoqueFisico: p.registro.estoqueFisico,
            estoqueSistema: p.registro.estoqueSistema,
            diferenca: p.registro.diferenca,
            situacao: p.registro.situacao,
            classificacao: p.registro.classificacao,
            observacoes: p.registro.observacoes,
            atualizadoEm: p.registro.atualizadoEm.toISOString(),
          }
        : null,
    })),
  }));

  const qs = (extra: Record<string, string>) => {
    const sp = new URLSearchParams({ data, ...extra });
    return `/estoque/conferencia?${sp.toString()}`;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Conferência de estoque"
        description="Registre o estoque físico e do sistema por produto. A diferença é calculada automaticamente e divergências são registradas para tratamento."
        badge={<Badge variant="outline">{formatDateBR(data)} · {weekdayLabel(data)}</Badge>}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={qs({ data: addDaysISO(data, -1) })}><ChevronLeft /> Dia anterior</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={qs({ data: addDaysISO(data, 1) })}>Próximo dia <ChevronRight /></Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/estoque/historico"><ClipboardList /> Histórico</Link>
            </Button>
          </>
        }
      />
      <EstoqueWorkspace data={data} empresas={empresas} usuarioId={user.id}
        podeLancar={hasAnyPermission(user, "estoque.lancar")} podeEditar={hasAnyPermission(user, "estoque.editar")}
        permitirSistemaNegativo={settings["estoque.permitir_sistema_negativo"]} empresaInicial={empresaFiltro} />
    </div>
  );
}

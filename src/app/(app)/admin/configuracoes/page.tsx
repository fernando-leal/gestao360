import { FormularioApi } from "@/components/formulario-api";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { hasPermission, requirePermission } from "@/lib/auth";
import { chavesBooleanas, opcoesCaixa } from "@/lib/configuracoes-editaveis";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Configurações" };

export default async function ConfiguracoesPage() {
  const user = await requirePermission("configuracoes.ver");
  const settings = await getSettings();
  const chaves = Object.keys(chavesBooleanas) as (keyof typeof chavesBooleanas)[];
  const tipos = Object.fromEntries(chaves.map((chave) => [chave, "booleano" as const]));
  return <div className="space-y-4">
    <PageHeader title="Configurações" description="Regras operacionais e parâmetros de segurança do Gestão360." />
    <Card className="max-w-3xl p-4">
      <FormularioApi url="/api/configuracoes" method="PUT" rotulo="Salvar configurações"
        desabilitado={!hasPermission(user, "configuracoes.gerenciar")}
        tipos={{ ...tipos, "caixa.campos_obrigatorios": "lista", "seguranca.sessao_horas": "numero", "seguranca.max_tentativas": "numero" }}>
        <label className="block space-y-1 text-sm">Nome do sistema
          <Input name="sistema.nome" required maxLength={80} defaultValue={settings["sistema.nome"]} />
        </label>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Campos obrigatórios do caixa</legend>
          {Object.entries(opcoesCaixa).map(([chave, nome]) => <label key={chave} className="flex gap-2 text-sm">
            <input type="checkbox" name="caixa.campos_obrigatorios" value={chave}
              defaultChecked={settings["caixa.campos_obrigatorios"].includes(chave)} />{nome}
          </label>)}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">Regras operacionais</legend>
          {chaves.map((chave) => <label key={chave} className="flex gap-2 text-sm">
            <input type="checkbox" name={chave} defaultChecked={settings[chave]} />{chavesBooleanas[chave]}
          </label>)}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Duração de novas sessões (horas)
            <Input type="number" name="seguranca.sessao_horas" required min={1} max={72} defaultValue={settings["seguranca.sessao_horas"]} />
          </label>
          <label className="space-y-1 text-sm">Máximo de tentativas de acesso
            <Input type="number" name="seguranca.max_tentativas" required min={1} max={20} defaultValue={settings["seguranca.max_tentativas"]} />
          </label>
        </div>
      </FormularioApi>
    </Card>
  </div>;
}

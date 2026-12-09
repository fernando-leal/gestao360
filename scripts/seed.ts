import { and, desc, eq, lte, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { getDb, schema } from "../src/db";
import { PERFIS_PADRAO, PERMISSOES_CATALOGO } from "../src/lib/constants";
import { SETTINGS_DEFAULTS } from "../src/lib/settings";
import { gerarConferencias } from "../src/lib/calendar";
import { addDaysISO, endOfMonthISO, startOfMonthISO, todayISO, isoWeekday } from "../src/lib/dates";
import { calcularCaixa, calcularEstoque } from "../src/lib/calc";

async function main() {
if (process.env.NODE_ENV === "production") {
  throw new Error("A carga de demonstração não pode ser executada em produção.");
}
const { db, client } = await getDb();

const existing = await db.select({ total: sql<number>`count(*)::int` }).from(schema.empresas);
const contas = await db.select({ id: schema.usuarios.id }).from(schema.usuarios).limit(1);
if ((existing[0]?.total ?? 0) > 0 || contas.length) {
  console.log("Use um banco vazio e separado para a demonstração. Nenhum dado foi inserido.");
  await client.close();
  process.exit(0);
}

let seedState = 20261208;
function rnd() {
  seedState = (seedState * 1664525 + 1013904223) % 4294967296;
  return seedState / 4294967296;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rnd() * arr.length)];
}
function money(n: number) {
  return n.toFixed(2);
}
function qty(n: number, casas: number) {
  return n.toFixed(casas);
}

const NOMES_LOJAS = [
  "Centro",
  "Zona Sul",
  "Zona Norte",
  "Bairro Industrial",
  "Avenida Principal",
  "Shopping Popular",
  "Vila Nova",
  "Jardim das Flores",
  "Rodoviária",
  "São Cristóvão",
  "Boa Vista",
  "Alto da Serra",
];
const CIDADES = [
  ["São Paulo", "SP"],
  ["Campinas", "SP"],
  ["Santo André", "SP"],
  ["Osasco", "SP"],
  ["Guarulhos", "SP"],
  ["São Bernardo do Campo", "SP"],
  ["Sorocaba", "SP"],
  ["Jundiaí", "SP"],
  ["Santos", "SP"],
  ["Ribeirão Preto", "SP"],
  ["Piracicaba", "SP"],
  ["Bauru", "SP"],
];

const CODIGOS = Array.from({ length: 12 }, (_, i) => `DEMO-${String(i + 1).padStart(2, "0")}`);
const hoje = todayISO();

// ---------- Calendário e configurações ----------
const [calendario] = await db
  .insert(schema.calendarios)
  .values({
    nome: "Calendário operacional padrão",
    descricao: "Conferências de segunda-feira a sábado, conforme definição inicial do processo.",
    diasSemana: [1, 2, 3, 4, 5, 6],
    padrao: true,
  })
  .returning({ id: schema.calendarios.id });

const settingsValues = Object.entries(SETTINGS_DEFAULTS)
  .filter(([, valor]) => valor !== null)
  .map(([chave, valor]) => ({
    chave,
    valor: valor as unknown,
  }));
await db.insert(schema.configuracoes).values(settingsValues).onConflictDoNothing();

// ---------- Permissões e perfis ----------
const permsInseridas = await db
  .insert(schema.permissoes)
  .values(
    PERMISSOES_CATALOGO.map((p) => ({
      chave: p.chave,
      modulo: p.modulo,
      acao: p.acao,
      descricao: p.descricao,
    })),
  )
  .onConflictDoNothing()
  .returning({ id: schema.permissoes.id, chave: schema.permissoes.chave });
const todasPerms = permsInseridas.length
  ? permsInseridas
  : await db.select({ id: schema.permissoes.id, chave: schema.permissoes.chave }).from(schema.permissoes);
const permPorChave = new Map(todasPerms.map((p) => [p.chave, p.id]));

const perfilIds: Record<string, number> = {};
for (const [nome, chaves] of Object.entries(PERFIS_PADRAO)) {
  const [perfil] = await db
    .insert(schema.perfis)
    .values({
      nome,
      descricao:
        nome === "Administrador"
          ? "Acesso global, configurações, usuários, importações e auditoria."
          : nome === "Gestor operacional"
            ? "Acompanhamento, conferências, divergências, relatórios e aprovações."
            : nome === "Operador"
              ? "Preenchimento de caixa e estoque, observações e anexos."
              : nome === "Auditor"
                ? "Consulta de conferências, divergências, histórico e relatórios."
                : "Visualização de dashboards e relatórios autorizados.",
      sistema: true,
    })
    .returning({ id: schema.perfis.id });
  perfilIds[nome] = perfil.id;
  const permIds = chaves.map((c) => permPorChave.get(c)).filter((v): v is number => !!v);
  if (permIds.length) {
    await db.insert(schema.perfilPermissoes).values(permIds.map((permissaoId) => ({ perfilId: perfil.id, permissaoId })));
  }
}

// ---------- Empresas ----------
const empresasCriadas = [];
for (let i = 0; i < CODIGOS.length; i++) {
  const [cidade, uf] = CIDADES[i];
  const [empresa] = await db
    .insert(schema.empresas)
    .values({
      codigo: CODIGOS[i],
      nomeFantasia: `Loja Demonstração ${String(i + 1).padStart(2, "0")} — ${NOMES_LOJAS[i]}`,
      razaoSocial: `Empresa de Demonstração ${String(i + 1).padStart(2, "0")} Ltda.`,
      email: `loja${String(i + 1).padStart(2, "0")}@demonstracao.local`,
      endereco: `Rua de Demonstração, ${100 + i * 17}`,
      cidade,
      estado: uf,
      responsavelNome: `Responsável Demo ${String(i + 1).padStart(2, "0")}`,
      dataInicio: addDaysISO(hoje, -120),
      ativo: true,
      observacoes: "Registro demonstrativo de desenvolvimento. Não representa uma empresa real.",
      modulos: { caixa: true, estoque: true },
      calendarioId: calendario.id,
    })
    .returning({ id: schema.empresas.id, codigo: schema.empresas.codigo, nomeFantasia: schema.empresas.nomeFantasia });
  empresasCriadas.push(empresa);
}

// ---------- Produtos ----------
const produtosBase = ["UN", "UN", "KG", "KG", "CX", "UN", "KG"].map((unidade, i) => ({
  codigoInterno: `ITEM-${i + 1}`,
  nome: `Produto de exemplo ${i + 1}`,
  descricao: "Item fictício para demonstração.",
  unidade,
  casas: unidade === "KG" ? 3 : 0,
  categoria: "Demonstração",
}));
const produtosCriados: { id: number; nome: string; unidade: string; casasDecimais: number }[] = [];
for (const p of produtosBase) {
  const [produto] = await db
    .insert(schema.produtos)
    .values({
      codigoInterno: p.codigoInterno,
      nome: p.nome,
      descricao: p.descricao,
      categoria: p.categoria,
      unidade: p.unidade,
      casasDecimais: p.casas,
      ativo: true,
    })
    .returning({ id: schema.produtos.id, nome: schema.produtos.nome, unidade: schema.produtos.unidade, casasDecimais: schema.produtos.casasDecimais });
  produtosCriados.push(produto);
}

await db.insert(schema.empresaProdutos).values(
  empresasCriadas.flatMap((empresa) =>
    produtosCriados.map((produto) => ({ empresaId: empresa.id, produtoId: produto.id })),
  ),
);

// ---------- Usuários ----------
const credenciaisDemo: { email: string; senha: string; perfil: string }[] = [];

async function criarUsuario(input: {
  nome: string;
  email: string;
  perfil: string;
  todasEmpresas: boolean;
  empresas?: number[];
}) {
  const senha = `G360!${randomBytes(16).toString("base64url")}`;
  const [usuario] = await db
    .insert(schema.usuarios)
    .values({
      nome: input.nome,
      email: input.email,
      senhaHash: await bcrypt.hash(senha, 10),
      ativo: true,
      todasEmpresas: input.todasEmpresas,
      emailVerificadoEm: new Date(),
      tema: "light",
    })
    .returning({ id: schema.usuarios.id });
  await db.insert(schema.usuarioPerfis).values({ usuarioId: usuario.id, perfilId: perfilIds[input.perfil] });
  if (input.empresas?.length) {
    await db.insert(schema.usuarioEmpresas).values(input.empresas.map((empresaId) => ({ usuarioId: usuario.id, empresaId })));
  }
  await db.insert(schema.preferenciasUsuario).values({
    usuarioId: usuario.id,
    emailAtivo: false,
    tipos: { pendencias: true, divergencias: true, fechamentos: true, importacoes: true },
    frequencia: "diaria",
  });
  credenciaisDemo.push({ email: input.email, senha, perfil: input.perfil });
  return usuario.id;
}

const adminId = await criarUsuario({ nome: "Administrador do Sistema", email: "admin@gestao360.local", perfil: "Administrador", todasEmpresas: true });
const gestorId = await criarUsuario({ nome: "Gestor Operacional Demo", email: "gestor@gestao360.local", perfil: "Gestor operacional", todasEmpresas: true });
const operadorId = await criarUsuario({
  nome: "Operador de Loja Demo",
  email: "operador@gestao360.local",
  perfil: "Operador",
  todasEmpresas: false,
  empresas: empresasCriadas.slice(0, 4).map((e) => e.id),
});
await criarUsuario({ nome: "Auditor Demo", email: "auditor@gestao360.local", perfil: "Auditor", todasEmpresas: true });
await criarUsuario({ nome: "Consulta Demo", email: "consulta@gestao360.local", perfil: "Consulta", todasEmpresas: true });

// ---------- Conferências previstas ----------
await gerarConferencias({ de: addDaysISO(hoje, -60), ate: addDaysISO(hoje, 10), criadoPor: adminId });

const datasOperacionais = (
  await db
    .selectDistinct({ data: schema.conferenciasPrevistas.data })
    .from(schema.conferenciasPrevistas)
    .where(and(lte(schema.conferenciasPrevistas.data, hoje), eq(schema.conferenciasPrevistas.modulo, "caixa")))
    .orderBy(desc(schema.conferenciasPrevistas.data))
    .limit(20)
)
  .map((r) => r.data)
  .reverse();

// ---------- Lançamentos demonstrativos ----------
let caixaCriados = 0;
let estoqueCriados = 0;
let divergenciasCriadas = 0;
const caixasCompletos: { empresaId: number; data: string }[] = [];
const estoquesCompletos: { empresaId: number; data: string }[] = [];
const divergenciasPendentes: { id: number; empresaId: number; tipo: "financeira" | "estoque" }[] = [];

for (let di = 0; di < datasOperacionais.length; di++) {
  const data = datasOperacionais[di];
  const isHoje = data === hoje;

  for (const empresa of empresasCriadas) {
    // Caixa: deixa parte das lojas pendente, com mais pendências no dia atual.
    const pularCaixa = isHoje ? rnd() < 0.35 : rnd() < 0.05;
    if (!pularCaixa) {
      const saldoInicial = Math.round((150 + rnd() * 3200) * 100) / 100;
      const vendas = rnd() < 0.08 ? null : Math.round(rnd() * 6200 * 100) / 100;
      const recebimentos = rnd() < 0.45 ? null : Math.round(rnd() * 2400 * 100) / 100;
      const repasses = rnd() < 0.5 ? null : Math.round(rnd() * 4000 * 100) / 100;
      const despesas = rnd() < 0.55 ? null : Math.round(rnd() * 900 * 100) / 100;
      const incompleto = rnd() < 0.13;
      const base = saldoInicial + (vendas ?? 0) + (recebimentos ?? 0) - (repasses ?? 0) - (despesas ?? 0);
      const divergir = !incompleto && rnd() < 0.18;
      let declarado: number | null = Math.round(base * 100) / 100;
      if (divergir) {
        const delta = (rnd() < 0.55 ? -1 : 1) * Math.round((0.5 + rnd() * 80) * 100) / 100;
        declarado = Math.round((base + delta) * 100) / 100;
      }
      if (incompleto) declarado = null;
      const calc = calcularCaixa(
        {
          saldoInicial: money(saldoInicial),
          vendas: vendas === null ? null : money(vendas),
          recebimentos: recebimentos === null ? null : money(recebimentos),
          repasses: repasses === null ? null : money(repasses),
          despesas: despesas === null ? null : money(despesas),
          declarado: declarado === null ? null : money(declarado),
        },
        { camposObrigatorios: ["saldo_inicial", "vendas", "declarado"], ausentesComoZero: true },
      );
      const resultado = calc.resultado;
      const situacao =
        resultado === "pendente"
          ? "em_preenchimento"
          : isHoje
            ? "aguardando_conferencia"
            : rnd() < 0.55
              ? "concluido"
              : rnd() < 0.75
                ? "aguardando_conferencia"
                : "em_analise";
      const [caixa] = await db
        .insert(schema.livroCaixa)
        .values({
          empresaId: empresa.id,
          data,
          saldoInicial: money(saldoInicial),
          vendas: vendas === null ? null : money(vendas),
          recebimentos: recebimentos === null ? null : money(recebimentos),
          repasses: repasses === null ? null : money(repasses),
          despesas: despesas === null ? null : money(despesas),
          saldoFinal: calc.saldoFinal,
          declarado: declarado === null ? null : money(declarado),
          diferenca: calc.diferenca,
          resultado,
          situacaoOperacional: situacao,
          origemInfo: pick(["whatsapp", "email", "excel", "telefone", "documento_fisico"]),
          observacoes: resultado === "falta" || resultado === "sobra" ? "Divergência identificada em dados demonstrativos." : null,
          criadoPor: pick([adminId, gestorId, operadorId]),
          atualizadoPor: pick([adminId, gestorId, operadorId]),
        })
        .returning({ id: schema.livroCaixa.id });
      caixaCriados++;
      if (resultado !== "pendente") caixasCompletos.push({ empresaId: empresa.id, data });

      if (resultado === "falta" || resultado === "sobra") {
        const situacaoDiv = pick(["identificada", "aguardando_analise", "em_tratamento", "resolvida", "justificada"]);
        const resolvida = situacaoDiv === "resolvida" || situacaoDiv === "justificada";
        const [div] = await db
          .insert(schema.divergencias)
          .values({
            numero: `FIN-${data.replace(/-/g, "")}-${String(caixa.id).padStart(6, "0")}`,
            tipo: "financeira",
            empresaId: empresa.id,
            dataRef: data,
            livroCaixaId: caixa.id,
            valorDiferenca: calc.diferenca!,
            situacao: situacaoDiv as "identificada",
            responsavelId: gestorId,
            descricao:
              resultado === "falta"
                ? "Falta de caixa identificada na conferência diária (demonstração)."
                : "Sobra de caixa identificada na conferência diária (demonstração).",
            justificativa: resolvida ? "Justificativa demonstrativa registrada para a ocorrência." : null,
            correcao: resolvida ? "Orientação registrada. Valores originais preservados." : null,
            resolvidaEm: resolvida ? new Date() : null,
          })
          .returning({ id: schema.divergencias.id });
        await db.insert(schema.historicoDivergencias).values({
          divergenciaId: div.id,
          situacaoNova: situacaoDiv,
          observacao: "Ocorrência criada a partir da conferência de caixa.",
          usuarioId: gestorId,
        });
        divergenciasCriadas++;
        if (!resolvida) divergenciasPendentes.push({ id: div.id, empresaId: empresa.id, tipo: "financeira" });
      }
    }

    // Estoque: dia conferido (todos os produtos) ou pendente.
    const pularEstoque = isHoje ? rnd() < 0.6 : rnd() < 0.4;
    if (!pularEstoque) {
      let todos = true;
      for (const produto of produtosCriados) {
        const casas = produto.casasDecimais;
        const fisico = Math.round(rnd() * 480 * 10 ** casas) / 10 ** casas;
        const divergir = rnd() < 0.1;
        const sistema = divergir
          ? Math.round((fisico + (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 20)) * 10 ** casas) / 10 ** casas
          : fisico;
        const calc = calcularEstoque(
          { estoqueFisico: qty(fisico, casas), estoqueSistema: qty(sistema, casas) },
          { permitirSistemaNegativo: false, casas },
        );
        if (calc.erro) {
          todos = false;
          continue;
        }
        const [conferencia] = await db
          .insert(schema.conferenciasEstoque)
          .values({
            empresaId: empresa.id,
            produtoId: produto.id,
            data,
            unidade: produto.unidade,
            estoqueFisico: qty(fisico, casas),
            estoqueSistema: qty(sistema, casas),
            diferenca: calc.diferenca,
            situacao: calc.situacao,
            classificacao: calc.classificacao,
            observacoes: calc.situacao === "divergente" ? "Divergência identificada em dados demonstrativos." : null,
            origemInfo: pick(["whatsapp", "email", "excel", "sistema_externo"]),
            criadoPor: pick([adminId, gestorId, operadorId]),
            atualizadoPor: pick([adminId, gestorId, operadorId]),
          })
          .returning({ id: schema.conferenciasEstoque.id });
        estoqueCriados++;
        if (calc.situacao === "divergente") {
          const situacaoDiv = pick(["identificada", "aguardando_retorno", "em_tratamento", "resolvida"]);
          const resolvida = situacaoDiv === "resolvida";
          const [div] = await db
            .insert(schema.divergencias)
            .values({
              numero: `EST-${data.replace(/-/g, "")}-${String(conferencia.id).padStart(6, "0")}`,
              tipo: "estoque",
              empresaId: empresa.id,
              dataRef: data,
              conferenciaEstoqueId: conferencia.id,
              produtoId: produto.id,
              valorDiferenca: calc.diferenca!,
              situacao: situacaoDiv as "identificada",
              responsavelId: gestorId,
              descricao: `Divergência de estoque no produto ${produto.nome} (demonstração).`,
              justificativa: resolvida ? "Justificativa demonstrativa registrada para a ocorrência." : null,
              correcao: resolvida ? "Contagem revisada; valores originais preservados." : null,
              resolvidaEm: resolvida ? new Date() : null,
            })
            .returning({ id: schema.divergencias.id });
          await db.insert(schema.historicoDivergencias).values({
            divergenciaId: div.id,
            situacaoNova: situacaoDiv,
            observacao: "Ocorrência criada a partir da conferência de estoque.",
            usuarioId: gestorId,
          });
          divergenciasCriadas++;
          if (!resolvida) divergenciasPendentes.push({ id: div.id, empresaId: empresa.id, tipo: "estoque" });
        }
      }
      if (todos) estoquesCompletos.push({ empresaId: empresa.id, data });
    }
  }
}

// Marca previstas concluídas
if (caixasCompletos.length) {
  for (const item of caixasCompletos) {
    await db
      .update(schema.conferenciasPrevistas)
      .set({ concluidaEm: new Date() })
      .where(
        and(
          eq(schema.conferenciasPrevistas.empresaId, item.empresaId),
          eq(schema.conferenciasPrevistas.modulo, "caixa"),
          eq(schema.conferenciasPrevistas.data, item.data),
        ),
      );
  }
}
if (estoquesCompletos.length) {
  for (const item of estoquesCompletos) {
    await db
      .update(schema.conferenciasPrevistas)
      .set({ concluidaEm: new Date() })
      .where(
        and(
          eq(schema.conferenciasPrevistas.empresaId, item.empresaId),
          eq(schema.conferenciasPrevistas.modulo, "estoque"),
          eq(schema.conferenciasPrevistas.data, item.data),
        ),
      );
  }
}

// ---------- Fechamento mensal demonstrativo ----------
const mesAnterior = addDaysISO(startOfMonthISO(hoje), -1);
const inicioMes = startOfMonthISO(mesAnterior);
const fimMes = endOfMonthISO(mesAnterior);
const [fechamento] = await db
  .insert(schema.fechamentos)
  .values({
    empresaId: null,
    modulo: "geral",
    tipo: "mensal",
    dataInicio: inicioMes,
    dataFim: fimMes,
    status: "fechado",
    resumo: {
      registrosPrevistos: 0,
      registrosPreenchidos: caixaCriados,
      pendencias: 0,
      divergencias: divergenciasCriadas,
      observacao: "Fechamento demonstrativo consolidado.",
    },
    fechadoPor: adminId,
    fechadoEm: new Date(),
    criadoPor: adminId,
  })
  .returning({ id: schema.fechamentos.id });
await db
  .update(schema.livroCaixa)
  .set({ fechamentoId: fechamento.id, situacaoOperacional: "fechado" })
  .where(and(sql`${schema.livroCaixa.data} >= ${inicioMes}`, sql`${schema.livroCaixa.data} <= ${fimMes}`));
await db
  .update(schema.conferenciasEstoque)
  .set({ fechamentoId: fechamento.id })
  .where(and(sql`${schema.conferenciasEstoque.data} >= ${inicioMes}`, sql`${schema.conferenciasEstoque.data} <= ${fimMes}`));

// ---------- Notificações ----------
const pendentesHoje = await db
  .select({ total: sql<number>`count(*)::int` })
  .from(schema.livroCaixa)
  .where(and(eq(schema.livroCaixa.data, hoje), eq(schema.livroCaixa.resultado, "pendente")));
const totalPendentesHoje = pendentesHoje[0]?.total ?? 0;

const notificacoes = [
  {
    usuarioId: adminId,
    tipo: "pendencia",
    titulo: "Conferências de hoje",
    mensagem: `${totalPendentesHoje} lançamento(s) de caixa ainda estão pendentes na data de hoje.`,
    link: "/pendencias",
    chave: `pendencia-caixa-${hoje}-admin`,
  },
  {
    usuarioId: gestorId,
    tipo: "pendencia",
    titulo: "Conferências de hoje",
    mensagem: `${totalPendentesHoje} lançamento(s) de caixa ainda estão pendentes na data de hoje.`,
    link: "/pendencias",
    chave: `pendencia-caixa-${hoje}-gestor`,
  },
  {
    usuarioId: adminId,
    tipo: "divergencia",
    titulo: "Divergências aguardando análise",
    mensagem: `${divergenciasPendentes.length} ocorrência(s) estão abertas e precisam de acompanhamento.`,
    link: "/divergencias",
    chave: `divergencias-abertas-${hoje}-admin`,
  },
  {
    usuarioId: adminId,
    tipo: "fechamento",
    titulo: "Fechamento mensal realizado",
    mensagem: `O fechamento consolidado de ${inicioMes.slice(5, 7)}/${inicioMes.slice(0, 4)} foi concluído.`,
    link: "/caixa/fechamentos",
    chave: `fechamento-${inicioMes}-admin`,
  },
];
for (const n of notificacoes) {
  await db.insert(schema.notificacoes).values(n).onConflictDoNothing();
}

// ---------- Auditoria ----------
await db.insert(schema.logsAuditoria).values({
  usuarioId: adminId,
  modulo: "sistema",
  acao: "instalacao_demo",
  entidade: "sistema",
  entidadeId: "seed",
  valoresDepois: {
    empresas: empresasCriadas.length,
    produtos: produtosCriados.length,
    caixas: caixaCriados,
    estoques: estoqueCriados,
    divergencias: divergenciasCriadas,
  },
  ip: "127.0.0.1",
});

console.log("Seed demonstrativo concluído.");
console.log(`Empresas: ${empresasCriadas.length} | Produtos: ${produtosCriados.length} | Caixas: ${caixaCriados} | Estoque: ${estoqueCriados} | Divergências: ${divergenciasCriadas}`);
console.log("Usuários de demonstração:");
for (const conta of credenciaisDemo) {
  console.log(`  ${conta.email} / ${conta.senha} (${conta.perfil})`);
}
console.log(`Data de referência: ${hoje} (dia da semana ${isoWeekday(hoje)})`);

await client.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

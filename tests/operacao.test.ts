import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import * as XLSX from "xlsx";
import { getDb, schema } from "../src/db";
import { hasPermission, type AuthUser } from "../src/lib/auth";
import { gerarConferencias } from "../src/lib/calendar";
import { analisarImportacao, confirmarImportacao, reverterImportacao } from "../src/lib/services/importacoes";
import { criarFechamento, reabrirFechamento } from "../src/lib/services/fechamentos";
import { normalizarEntrada, salvarCaixa } from "../src/lib/services/caixa";
import { normalizarEntradaEstoque } from "../src/lib/services/estoque";

test("migração, escopo, calendário e importação de caixa em banco isolado", async (t) => {
  const pasta = await mkdtemp(path.join(tmpdir(), "gestao360-test-"));
  process.env.DATABASE_DIR = path.join(pasta, "db");
  process.env.UPLOAD_DIR = path.join(pasta, "uploads");
  t.after(async () => {
    await (await getDb()).client.close();
    await rm(pasta, { recursive: true, force: true });
  });
  const { db } = await getDb();
  const [conta] = await db.insert(schema.usuarios).values({ nome: "Operador teste", email: "operador@example.test" }).returning();
  const [calendario] = await db.insert(schema.calendarios).values({ nome: "Padrão", padrao: true, diasSemana: [1, 2, 3, 4, 5, 6] }).returning();
  const [loja] = await db.insert(schema.empresas).values({
    nomeFantasia: "Loja 13", codigo: "13", calendarioId: calendario.id, modulos: { caixa: true, estoque: false },
  }).returning();
  const user: AuthUser = {
    id: conta.id, nome: conta.nome, email: conta.email, telefone: null, tema: "light",
    isAdmin: false, todasEmpresas: false, perfis: [], permissoes: ["caixa.ver", "importacoes.executar", "caixa.importar"],
    empresas: [loja], empresaSelecionada: loja, empresaSelecionadaId: loja.id,
  };
  assert.equal(hasPermission(user, "caixa.ver"), true);
  assert.equal(hasPermission(user, "usuarios.gerenciar"), false);

  const intervalo = { de: "2026-11-07", ate: "2026-11-08", empresaIds: [loja.id] };
  assert.equal((await gerarConferencias(intervalo)).geradas, 1);
  assert.equal((await gerarConferencias(intervalo)).geradas, 0);
  const [prevista] = await db.select().from(schema.conferenciasPrevistas);
  await db.insert(schema.excecoesCalendario).values({ calendarioId: calendario.id, data: intervalo.de, tipo: "feriado" });
  assert.equal((await gerarConferencias(intervalo)).suspensas, 1);
  const [suspensa] = await db.select().from(schema.conferenciasPrevistas);
  assert.equal(suspensa.id, prevista.id);
  assert.ok(suspensa.suspensaEm);
  await db.insert(schema.excecoesCalendario).values({ calendarioId: calendario.id, empresaId: loja.id, data: intervalo.de, tipo: "extraordinaria" });
  assert.equal((await gerarConferencias(intervalo)).reativadas, 1);
  assert.equal((await db.select().from(schema.conferenciasPrevistas))[0].suspensaEm, null);

  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, XLSX.utils.aoa_to_sheet([
    ["2026-11-07", "INICO", "VENDAS", "RECEBIMENTO", "REPASSES", "DISPESAS", "FINAL SISTEMA", "DECLARA", "FALTA OU SOBRA"],
    [13, 100, 30, null, null, null, 130, 130, 0],
  ]), "novembro");
  const buffer = XLSX.write(livro, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const arquivo = new File([new Uint8Array(buffer)], "caixa-teste.xlsx");
  const analise = await analisarImportacao(user, { arquivo, tipo: "livro_caixa" });
  assert.equal(analise.novos, 1);
  assert.equal(analise.linhas[0].empresaId, loja.id);
  assert.equal(analise.linhas[0].data, "2026-11-07");
  assert.equal(analise.linhas[0].linha, 2);
  assert.equal((await db.select().from(schema.livroCaixa)).length, 0);

  await assert.rejects(confirmarImportacao({ ...user, id: conta.id + 1 }, analise.importacaoId), { status: 403 });
  assert.equal((await confirmarImportacao(user, analise.importacaoId)).importados, 1);
  const [salvo] = await db.select().from(schema.livroCaixa);
  assert.equal(salvo.origemAba, "novembro");
  assert.equal(salvo.saldoFinal, "130.00");
  await assert.rejects(db.insert(schema.livroCaixa).values({
    empresaId: loja.id, data: salvo.data, resultado: "pendente", situacaoOperacional: "nao_iniciado",
  }).execute(), (erro: unknown) => (erro as { cause?: { code?: string } })?.cause?.code === "23505");

  const repetida = await analisarImportacao(user, { arquivo, tipo: "livro_caixa" });
  assert.equal(repetida.existentes, 1);
  assert.equal((await confirmarImportacao(user, repetida.importacaoId)).ignorados, 1);
  assert.equal((await reverterImportacao(user, analise.importacaoId, "Reversão de teste")).removidos, 1);
  assert.equal((await db.select().from(schema.livroCaixa)).length, 0);

  assert.throws(() => normalizarEntrada({ saldoInicial: "inválido" }), { status: 400 });
  assert.throws(() => normalizarEntradaEstoque({ estoqueFisico: "inválido" }), { status: 400 });
  assert.equal(normalizarEntrada({ saldoInicial: "0" }).saldoInicial, "0.00");

  const gestor = { ...user, permissoes: [...user.permissoes, "caixa.fechar", "caixa.lancar"] };
  const periodo = { modulo: "caixa", tipo: "diario", empresaId: loja.id, dataInicio: "2026-11-08", dataFim: "2026-11-08" } as const;
  await assert.rejects(criarFechamento(gestor, { ...periodo, dataFim: "2026-11-31" }), { status: 400 });
  const fechamento = await criarFechamento(gestor, periodo);
  assert.ok(fechamento.fechamentoId);
  const idFechamento = fechamento.fechamentoId;
  await assert.rejects(criarFechamento(gestor, periodo), { status: 409 });
  const entrada = normalizarEntrada({ empresaId: loja.id, data: periodo.dataInicio, saldoInicial: "100", vendas: "20", declarado: "120" });
  await assert.rejects(salvarCaixa(gestor, entrada), { status: 409 });
  await assert.rejects(reabrirFechamento(gestor, idFechamento, "Teste de fechamento"), { status: 403 });
  const revisor = { ...user, permissoes: ["caixa.reabrir"] };
  await reabrirFechamento(revisor, idFechamento, "Teste de fechamento");
  await assert.rejects(salvarCaixa(gestor, { ...entrada, situacaoOperacional: "fechado" }), { status: 400 });
  const novoCaixa = await salvarCaixa(gestor, entrada);
  assert.equal(novoCaixa.registro.situacaoOperacional, "aguardando_conferencia");
  await assert.rejects(salvarCaixa(gestor, { ...entrada, versao: novoCaixa.registro.versao }), { status: 403 });
});

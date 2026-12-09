import assert from "node:assert/strict";
import { test } from "node:test";
import { calcularCaixa, calcularEstoque } from "../src/lib/calc";
import { parseValorImportado } from "../src/lib/services/importacoes";

const regrasCaixa = { camposObrigatorios: ["saldo_inicial", "vendas", "declarado"], ausentesComoZero: true };
const caixa = { saldoInicial: "100.00", vendas: "30.00", recebimentos: "5.50", repasses: "10.00", despesas: "2.50", declarado: "123.00" };

test("calcula saldo e distingue falta, sobra e ausência", () => {
  const resultado = calcularCaixa(caixa, regrasCaixa);
  assert.equal(resultado.saldoFinal, "123.00");
  assert.equal(resultado.resultado, "sem_divergencia");
  assert.equal(calcularCaixa({ ...caixa, declarado: "122.99" }, regrasCaixa).resultado, "falta");
  assert.equal(calcularCaixa({ ...caixa, declarado: "123.01" }, regrasCaixa).resultado, "sobra");
  assert.equal(calcularCaixa({ ...caixa, declarado: null }, regrasCaixa).resultado, "pendente");
  assert.equal(calcularCaixa({ ...caixa, declarado: "0.00" }, regrasCaixa).diferenca, "-123.00");
});

test("conferência de estoque aceita zero, conserva milésimos e rejeita físico negativo", () => {
  const regras = { permitirSistemaNegativo: false, casas: 3 };
  assert.equal(calcularEstoque({ estoqueFisico: "0", estoqueSistema: "0" }, regras).situacao, "ok");
  assert.equal(calcularEstoque({ estoqueFisico: "0", estoqueSistema: null }, regras).situacao, "pendente");
  assert.equal(calcularEstoque({ estoqueFisico: "0", estoqueSistema: "0.001" }, regras).diferenca, "-0.001");
  assert.ok(calcularEstoque({ estoqueFisico: "-1", estoqueSistema: "0" }, regras).erro);
  assert.ok(calcularEstoque({ estoqueFisico: "1.001", estoqueSistema: "1.000" }, { ...regras, casas: 0 }).erro);
});

test("importador diferencia moeda localizada, zero, ausência e quantidade com três casas", () => {
  assert.equal(parseValorImportado("R$ 1.250,50"), "1250.50");
  assert.equal(parseValorImportado("R$ 1,250.50"), "1250.50");
  assert.equal(parseValorImportado("0"), "0.00");
  assert.equal(parseValorImportado(null), null);
  assert.equal(parseValorImportado(12.345, 3), "12.345");
  assert.equal(parseValorImportado("12,345", 3), "12.345");
});

import { and, eq, inArray, sql } from "drizzle-orm";
import * as XLSX from "xlsx";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { getDb, schema } from "@/db";
import type { AuthUser } from "@/lib/auth";
import { ApiError } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { calcularCaixa, calcularEstoque } from "@/lib/calc";
import { auditar } from "@/lib/audit";
import { isDateISO } from "@/lib/dates";
import { salvarCaixa } from "@/lib/services/caixa";
import { salvarEstoque } from "@/lib/services/estoque";

export type ImportTipo = "livro_caixa" | "estoque";

type LinhaAnalise = {
  linha: number;
  aba: string;
  data: string | null;
  empresaId?: number;
  empresaTexto?: string | null;
  produtoId?: number;
  produtoTexto?: string | null;
  dados: Record<string, unknown>;
  calculado?: Record<string, unknown>;
  status: "novo" | "existente" | "erro" | "ignorado";
  erros: string[];
  avisos: string[];
};

const normalizar = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"].map(normalizar);

export function parseValorImportado(valor: unknown, casas = 2): string | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor.toFixed(casas) : null;
  let t = String(valor).trim();
  if (t === "" || /^-+$/.test(t)) return null;
  t = t.replace(/R\$/gi, "").replace(/\s/g, "");
  if (!/^[\d,.\-()]+$/.test(t) || !/\d/.test(t)) return null;
  const negativo = /^\(.*\)$/.test(t) || t.startsWith("-");
  t = t.replace(/[()]/g, "").replace(/^-/, "");
  const ultimaVirgula = t.lastIndexOf(",");
  const ultimoPonto = t.lastIndexOf(".");
  if (ultimaVirgula >= 0 && ultimoPonto >= 0) {
    if (ultimaVirgula > ultimoPonto) t = t.replace(/\./g, "").replace(",", ".");
    else t = t.replace(/,/g, "");
  } else if (ultimaVirgula >= 0) {
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (ultimoPonto >= 0) {
    const partes = t.split(".");
    if (partes.length > 2) t = t.replace(/\./g, "");
    else if (casas === 2 && partes[1]?.length === 3 && partes[0].length > 1) t = t.replace(/\./g, "");
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return (negativo ? -n : n).toFixed(casas);
}

function parseQuantidadeImportada(valor: unknown): string | null {
  return parseValorImportado(valor, 3);
}

function dataDeCell(valor: unknown): string | null {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return new Date(valor.getTime() - valor.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }
  if (typeof valor === "number" && valor > 20000 && valor < 60000) {
    const d = XLSX.SSF.parse_date_code(valor);
    if (d) return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const texto = String(valor ?? "").trim();
  if (!texto) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(texto);
  if (br) {
    const dia = Number(br[1]);
    const mes = Number(br[2]);
    const ano = Number(br[3]) < 100 ? 2000 + Number(br[3]) : Number(br[3]);
    if (mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31) return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  const MESES: Record<string, number> = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  const dm = /^(\d{1,2})[-/\s]([a-zA-Zç]{3,})/i.exec(texto);
  if (dm) {
    const mesNome = normalizar(dm[2]).slice(0, 3);
    const mes = MESES[mesNome];
    if (mes) {
      const ano = new Date().getFullYear();
      return `${ano}-${String(mes).padStart(2, "0")}-${String(dm[1]).padStart(2, "0")}`;
    }
  }
  return null;
}

function valorCelula(row: unknown[], indice: number) {
  return indice >= 0 ? row[indice] : null;
}

function cabecalhoCaixa(row: unknown[]) {
  const texto = row.map(normalizar).join("|");
  return (texto.includes("inico") || texto.includes("inicio")) && texto.includes("vendas") && texto.includes("declara");
}

function cabecalhoEstoque(row: unknown[]) {
  const texto = row.map(normalizar).join("|");
  return texto.includes("produto") && texto.includes("estoque") && (texto.includes("loja") || texto.includes("empresa"));
}

function acharColuna(headers: string[], ...nomes: string[]) {
  for (const nome of nomes) {
    const exato = headers.findIndex((h) => h === nome);
    if (exato >= 0) return exato;
  }
  for (const nome of nomes) {
    const parcial = headers.findIndex((h) => h.includes(nome));
    if (parcial >= 0) return parcial;
  }
  return -1;
}

function numeroDaLoja(texto: string): string | null {
  const m = /(?:loja|empresa|filial)?\s*0*(\d{1,4})\s*$/i.exec(texto.trim());
  return m ? String(Number(m[1])) : null;
}

async function empresasDoUsuario(user: AuthUser) {
  const { db } = await getDb();
  const ids = user.empresas.map((e) => e.id);
  if (ids.length === 0) return [];
  return db.select({ id: schema.empresas.id, codigo: schema.empresas.codigo, nome: schema.empresas.nomeFantasia, modulos: schema.empresas.modulos, ativo: schema.empresas.ativo }).from(schema.empresas).where(inArray(schema.empresas.id, ids));
}

function casarEmpresa(
  empresas: Awaited<ReturnType<typeof empresasDoUsuario>>,
  texto: string,
) {
  const alvo = normalizar(texto);
  if (!alvo) return null;
  const porCodigo = empresas.find((e) => normalizar(e.codigo) === alvo);
  if (porCodigo) return porCodigo;
  const porNome = empresas.find((e) => normalizar(e.nome) === alvo);
  if (porNome) return porNome;
  const numero = numeroDaLoja(texto);
  if (numero) {
    const porNumero = empresas.find((e) => normalizar(e.codigo) === numero || numeroDaLoja(e.nome) === numero);
    if (porNumero) return porNumero;
  }
  return null;
}

async function produtosDisponiveis(empresaIds: number[]) {
  if (empresaIds.length === 0) return [];
  const { db } = await getDb();
  return db
    .select({
      id: schema.produtos.id,
      empresaId: schema.empresaProdutos.empresaId,
      nome: schema.produtos.nome,
      codigo: schema.produtos.codigoInterno,
      casas: schema.produtos.casasDecimais,
      unidade: schema.produtos.unidade,
    })
    .from(schema.empresaProdutos)
    .innerJoin(schema.produtos, eq(schema.produtos.id, schema.empresaProdutos.produtoId))
    .where(and(inArray(schema.empresaProdutos.empresaId, empresaIds), eq(schema.empresaProdutos.ativo, true), eq(schema.produtos.ativo, true)));
}

export async function analisarImportacao(
  user: AuthUser,
  input: { arquivo: File; tipo: ImportTipo; empresaId?: number | null },
) {
  if (input.arquivo.size === 0) throw new ApiError(400, "Arquivo vazio.");
  if (input.arquivo.size > 15 * 1024 * 1024) throw new ApiError(400, "Arquivo maior que o limite de 15 MB.");
  const nome = input.arquivo.name;
  if (nome.length > 180) throw new ApiError(400, "O nome do arquivo deve ter até 180 caracteres.");
  if (!/\.(xlsx|xls|csv)$/i.test(nome)) throw new ApiError(400, "Formato não suportado. Envie .xlsx, .xls ou .csv.");
  if (input.empresaId && !user.empresas.some((e) => e.id === input.empresaId)) throw new ApiError(403, "Empresa não autorizada.");

  const buffer = Buffer.from(await input.arquivo.arrayBuffer());
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
  } catch {
    throw new ApiError(400, "Não foi possível ler a planilha. Verifique se o arquivo não está corrompido.");
  }
  if (wb.SheetNames.length === 0) throw new ApiError(400, "A planilha não possui abas.");
  if (wb.SheetNames.length > 30) throw new ApiError(400, "A planilha excede o limite de 30 abas.");
  let totalCelulas = 0;
  for (const aba of wb.SheetNames) {
    const referencia = wb.Sheets[aba]["!ref"];
    if (!referencia) continue;
    const { s, e } = XLSX.utils.decode_range(referencia);
    totalCelulas += (e.r - s.r + 1) * (e.c - s.c + 1);
  }
  if (totalCelulas > 500_000) throw new ApiError(400, "A área utilizada da planilha excede 500 mil células.");

  const empresas = await empresasDoUsuario(user);
  const empresaFixa = input.empresaId ?? null;
  const settings = await getSettings();
  const linhas: LinhaAnalise[] = [];
  const avisosGlobais: string[] = [];
  let layout = "não identificado";

  if (input.tipo === "livro_caixa") {
    for (const aba of wb.SheetNames) {
      const sheet = wb.Sheets[aba];
      const inicio = XLSX.utils.decode_range(sheet["!ref"] ?? "A1").s.r;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });
      let referencia: string | null = null;
      const mesDaAba = MESES.indexOf(normalizar(aba)) + 1;
      let avisoMesRegistrado = false;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i] ?? [];
        if (cabecalhoCaixa(row)) {
          referencia = dataDeCell(row[0]);
          layout = "livro caixa por blocos de data (INICO / VENDAS / RECEBIMENTO / REPASSES / DISPESAS / FINAL SISTEMA / DECLARA)";
          if (referencia && mesDaAba > 0 && Number(referencia.slice(5, 7)) !== mesDaAba && !avisoMesRegistrado) {
            avisosGlobais.push(`A aba "${aba}" contém cabeçalhos com mês diferente do nome da aba. Esses lançamentos exigem correção na origem.`);
            avisoMesRegistrado = true;
          }
          continue;
        }
        if (!referencia || !isDateISO(referencia) || !numeroDaLoja(String(row[0] ?? ""))) continue;
        const data = referencia;
        const empresaTexto = String(row[0]);
        const empresa = casarEmpresa(empresas, empresaTexto);
        if (empresaFixa && empresa?.id !== empresaFixa) continue;
        const bruto = {
          saldoInicial: parseValorImportado(valorCelula(row, 1)),
          vendas: parseValorImportado(valorCelula(row, 2)),
          recebimentos: parseValorImportado(valorCelula(row, 3)),
          repasses: parseValorImportado(valorCelula(row, 4)),
          despesas: parseValorImportado(valorCelula(row, 5)),
          finalPlanilha: parseValorImportado(valorCelula(row, 6)),
          declarado: parseValorImportado(valorCelula(row, 7)),
          diferencaPlanilha: parseValorImportado(valorCelula(row, 8)),
        };
        const celulasEntrada = [1, 2, 3, 4, 5, 7].map((coluna) => row[coluna]);
        if (!celulasEntrada.some((valor) => String(valor ?? "").trim() !== "")) continue;

        const calc = calcularCaixa(bruto, {
          camposObrigatorios: settings["caixa.campos_obrigatorios"],
          ausentesComoZero: settings["caixa.ausentes_como_zero"],
        });
        const avisos: string[] = [];
        const erros: string[] = [];
        if (!empresa?.modulos?.caixa) erros.push("Empresa não autorizada ou com livro caixa desabilitado.");
        if (mesDaAba > 0 && Number(data.slice(5, 7)) !== mesDaAba) erros.push("A data do cabeçalho não pertence ao mês indicado na aba.");
        if (celulasEntrada.some((valor) => String(valor ?? "").trim() !== "" && parseValorImportado(valor) === null)) {
          erros.push("Um ou mais campos de lançamento contêm números inválidos.");
        }
        if (bruto.finalPlanilha && calc.saldoFinal && Math.abs(Number(bruto.finalPlanilha) - Number(calc.saldoFinal)) > 0.005) {
          avisos.push(`Final da planilha (${bruto.finalPlanilha}) difere do cálculo oficial (${calc.saldoFinal}). O valor oficial será usado.`);
        }
        if (bruto.diferencaPlanilha !== null && calc.diferenca !== null && Math.abs(Number(bruto.diferencaPlanilha) - Number(calc.diferenca)) > 0.005) {
          avisos.push(`Diferença da planilha (${bruto.diferencaPlanilha}) difere do cálculo oficial (${calc.diferenca}).`);
        }
        if (calc.camposAusentes.length > 0) avisos.push(`Campos obrigatórios ausentes: ${calc.camposAusentes.join(", ")}.`);
        if (bruto.saldoInicial === null) avisos.push("Saldo inicial ausente.");

        linhas.push({
          linha: inicio + i + 1,
          aba,
          data,
          empresaId: empresa?.id,
          empresaTexto: empresa ? `${empresa.codigo} · ${empresa.nome}` : empresaTexto,
          dados: bruto,
          calculado: { saldoFinal: calc.saldoFinal, diferenca: calc.diferenca, resultado: calc.resultado },
          status: erros.length ? "erro" : "novo",
          erros,
          avisos,
        });
      }
    }
    if (linhas.length === 0) throw new ApiError(400, "Nenhum lançamento de caixa foi reconhecido. Verifique o layout da planilha.");
  } else {
    let encontrou = false;
    const produtos = await produtosDisponiveis(empresas.map((e) => e.id));
    for (const aba of wb.SheetNames) {
      const sheet = wb.Sheets[aba];
      const inicio = XLSX.utils.decode_range(sheet["!ref"] ?? "A1").s.r;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null });
      let headers: string[] | null = null;
      let col = { data: -1, loja: -1, produto: -1, fisico: -1, sistema: -1, diferenca: -1, obs: -1 };
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i] ?? [];
        if (!headers && cabecalhoEstoque(row)) {
          const h = row.map(normalizar);
          col = {
            data: acharColuna(h, "data"),
            loja: acharColuna(h, "loja", "empresa", "filial"),
            produto: acharColuna(h, "produto", "item", "descricao"),
            fisico: acharColuna(h, "estoque fisico", "fisico", "contagem"),
            sistema: acharColuna(h, "estoque no sistema", "estoque sistema", "sistema"),
            diferenca: acharColuna(h, "diferenca"),
            obs: acharColuna(h, "observacoes", "observacao", "justificativa"),
          };
          if (col.data >= 0 && col.loja >= 0 && col.produto >= 0 && col.fisico >= 0 && col.sistema >= 0) {
            headers = h;
            encontrou = true;
            layout = "estoque tabular (Data / Loja / Produto / Estoque físico / Estoque no sistema / Diferença / Situação)";
          }
          continue;
        }
        if (!headers) continue;
        const data = dataDeCell(valorCelula(row, col.data));
        const empresaTexto = String(valorCelula(row, col.loja) ?? "").trim();
        const produtoTexto = String(valorCelula(row, col.produto) ?? "").trim();
        if (!data && !empresaTexto && !produtoTexto) continue;
        const fisicoTexto = valorCelula(row, col.fisico);
        const sistemaTexto = valorCelula(row, col.sistema);
        const obs = String(valorCelula(row, col.obs) ?? "").trim();
        const fisico = parseQuantidadeImportada(fisicoTexto);
        const sistema = parseQuantidadeImportada(sistemaTexto);

        const empresa = casarEmpresa(empresas, empresaTexto);
        if (empresaFixa && empresa?.id !== empresaFixa) continue;
        const erros: string[] = [];
        const avisos: string[] = [];
        if (!data || !isDateISO(data)) erros.push("Data inválida ou ausente.");
        if (!empresa) erros.push(`Loja/empresa não encontrada: "${empresaTexto}".`);
        else if (!empresa.modulos?.estoque) erros.push("Módulo de estoque não habilitado para a empresa.");
        if (!produtoTexto) erros.push("Produto ausente.");
        if (fisico === null && String(fisicoTexto ?? "").trim()) erros.push("Valor de estoque físico inválido.");
        if (sistema === null && String(sistemaTexto ?? "").trim()) erros.push("Valor de estoque no sistema inválido.");
        if (fisico === null && sistema === null && !erros.length) {
          linhas.push({
            linha: inicio + i + 1, aba, data, empresaId: empresa?.id, empresaTexto: empresa ? `${empresa.codigo} · ${empresa.nome}` : empresaTexto,
            produtoTexto, dados: { fisico: null, sistema: null, observacoes: obs || null }, status: "ignorado",
            erros: [], avisos: ["Sem contagem preenchida — linha não será importada."],
          });
          continue;
        }
        if (fisico === null || sistema === null) avisos.push("Conferência incompleta: será importada como pendente.");

        let produtoId: number | undefined;
        let casas = 0;
        if (empresa && produtoTexto) {
          const alvo = normalizar(produtoTexto);
          const achado = produtos.find((p) => p.empresaId === empresa.id && (normalizar(p.nome) === alvo || normalizar(p.codigo) === alvo));
          if (!achado) erros.push(`Produto não cadastrado/vinculado à empresa: "${produtoTexto}".`);
          else {
            produtoId = achado.id;
            casas = achado.casas;
          }
        }
        const calc = produtoId ? calcularEstoque({ estoqueFisico: fisico, estoqueSistema: sistema }, { permitirSistemaNegativo: settings["estoque.permitir_sistema_negativo"], casas }) : null;
        if (calc?.erro) erros.push(calc.erro);
        const diferencaPlanilha = parseQuantidadeImportada(valorCelula(row, col.diferenca));
        if (calc?.diferenca != null && diferencaPlanilha != null && Number(diferencaPlanilha) !== Number(calc.diferenca)) {
          avisos.push(`Diferença informada (${diferencaPlanilha}) difere do cálculo oficial (${calc.diferenca}).`);
        }

        linhas.push({
          linha: inicio + i + 1,
          aba,
          data,
          empresaId: empresa?.id,
          empresaTexto: empresa ? `${empresa.codigo} · ${empresa.nome}` : empresaTexto,
          produtoId,
          produtoTexto,
          dados: { fisico, sistema, diferencaPlanilha, observacoes: obs || null },
          calculado: calc ? { diferenca: calc.diferenca, situacao: calc.situacao, classificacao: calc.classificacao } : undefined,
          status: erros.length > 0 ? "erro" : "novo",
          erros,
          avisos,
        });
      }
    }
    if (!encontrou) throw new ApiError(400, "Cabeçalho de estoque não reconhecido. Esperado: Data, Loja, Produto, Estoque físico, Estoque no sistema.");
  }

  // Detecta nomes sequenciais típicos de planilha-modelo
  if (settings["importacao.detectar_nomes_sequenciais"] && input.tipo === "estoque") {
    const sequenciais = new Set(linhas.filter((l) => l.produtoTexto && /^[a-z]+\s*\d+$/i.test(l.produtoTexto.trim())).map((l) => normalizar(l.produtoTexto)));
    if (sequenciais.size >= 8) {
      avisosGlobais.push(`Foram detectados ${sequenciais.size} nomes de produtos sequenciais (ex.: Ac1, Ac2...). Isso indica planilha-modelo; confirme os produtos reais antes de importar.`);
    }
  }
  const semEmpresa = linhas.filter((l) => l.erros.some((e) => e.includes("não encontrada") || e.includes("não cadastrado"))).length;
  if (semEmpresa > 0) avisosGlobais.push(`${semEmpresa} linha(s) com empresa/produto não cadastrado não serão importadas.`);
  const chaves = new Map<string, LinhaAnalise[]>();
  for (const linha of linhas) {
    if (linha.status !== "novo") continue;
    const chave = `${linha.empresaId}:${linha.produtoId ?? ""}:${linha.data}`;
    const iguais = chaves.get(chave) ?? [];
    iguais.push(linha);
    chaves.set(chave, iguais);
  }
  for (const iguais of chaves.values()) {
    if (iguais.length < 2) continue;
    for (const linha of iguais) {
      linha.status = "erro";
      linha.erros.push("Chave repetida na planilha. Revise as linhas duplicadas antes de importar.");
    }
  }

  // Marca existentes sem sobrescrever
  if (linhas.length > 0) {
    const { db } = await getDb();
    if (input.tipo === "livro_caixa") {
      const datas = [...new Set(linhas.map((l) => l.data).filter((d): d is string => !!d))];
      const ids = [...new Set(linhas.flatMap((linha) => linha.empresaId ? [linha.empresaId] : []))];
      if (datas.length && ids.length) {
        const existentes = await db
          .select({ data: schema.livroCaixa.data, empresaId: schema.livroCaixa.empresaId })
          .from(schema.livroCaixa)
          .where(and(inArray(schema.livroCaixa.empresaId, ids), inArray(schema.livroCaixa.data, datas)));
        const set = new Set(existentes.map((e) => `${e.empresaId}:${e.data}`));
        for (const l of linhas) if (l.status === "novo" && set.has(`${l.empresaId}:${l.data}`)) l.status = "existente";
      }
    } else {
      const empresasIds = [...new Set(linhas.map((l) => l.empresaId).filter((v): v is number => !!v))];
      if (empresasIds.length) {
        const datas = linhas.map((l) => l.data).filter((d): d is string => !!d);
        const existentes = datas.length
          ? await db
              .select({ empresaId: schema.conferenciasEstoque.empresaId, produtoId: schema.conferenciasEstoque.produtoId, data: schema.conferenciasEstoque.data })
              .from(schema.conferenciasEstoque)
              .where(and(inArray(schema.conferenciasEstoque.empresaId, empresasIds), inArray(schema.conferenciasEstoque.data, datas)))
          : [];
        const set = new Set(existentes.map((e) => `${e.empresaId}:${e.produtoId}:${e.data}`));
        for (const l of linhas) {
          if (l.status === "erro" || l.status === "ignorado") continue;
          if (l.empresaId && l.produtoId && l.data && set.has(`${l.empresaId}:${l.produtoId}:${l.data}`)) l.status = "existente";
        }
      }
    }
  }

  // Persiste arquivo privado + histórico da análise
  const pasta = path.resolve(process.env.UPLOAD_DIR ?? ".data/uploads", "importacoes");
  await mkdir(pasta, { recursive: true });
  const nomeSeguro = `${randomUUID()}-${nome.replace(/[^\w.-]/g, "_")}`;
  const caminho = path.join(pasta, nomeSeguro);
  await writeFile(caminho, buffer);

  const { db } = await getDb();
  const novos = linhas.filter((l) => l.status === "novo").length;
  const existentesCount = linhas.filter((l) => l.status === "existente").length;
  const errosCount = linhas.filter((l) => l.status === "erro").length;
  const ignorados = linhas.filter((l) => l.status === "ignorado").length;
  const avisosCount = linhas.filter((l) => l.avisos.length > 0).length;

  const [importacao] = await db
    .insert(schema.importacoes)
    .values({
      tipo: input.tipo,
      arquivoNome: nome,
      arquivoCaminho: caminho,
      status: "validado",
      totalLinhas: linhas.length,
      importados: 0,
      ignorados: ignorados,
      erros: errosCount,
      resumo: {
        layout,
        abas: wb.SheetNames,
        novos,
        existentes: existentesCount,
        erros: errosCount,
        ignorados,
        comAvisos: avisosCount,
        avisosGlobais,
        empresaId: empresaFixa,
      },
      mapeamento: { layout, tipo: input.tipo, versao: 2 },
      usuarioId: user.id,
    })
    .returning();

  const chunk = 200;
  for (let i = 0; i < linhas.length; i += chunk) {
    const parte = linhas.slice(i, i + chunk);
    await db.insert(schema.importacaoRegistros).values(
      parte.map((l) => ({
        importacaoId: importacao.id,
        linha: l.linha,
        dados: { ...l, aba: l.aba } as Record<string, unknown>,
        status: l.status,
        erro: l.erros.length ? l.erros.join(" ") : null,
      })),
    );
  }

  await auditar({
    usuarioId: user.id,
    empresaId: empresaFixa,
    modulo: "importações",
    acao: "importacao_analisada",
    entidade: "importacao",
    entidadeId: importacao.id,
    valoresDepois: { tipo: input.tipo, arquivo: nome, total: linhas.length, novos, existentes: existentesCount, erros: errosCount },
  });

  return {
    importacaoId: importacao.id,
    layout,
    abas: wb.SheetNames,
    total: linhas.length,
    novos,
    existentes: existentesCount,
    erros: errosCount,
    ignorados,
    avisosGlobais,
    linhas: linhas.slice(0, 300),
    truncado: linhas.length > 300,
  };
}

const lotesEmProcessamento = new Set<number>();

export async function confirmarImportacao(user: AuthUser, importacaoId: number) {
  if (lotesEmProcessamento.has(importacaoId)) throw new ApiError(409, "Este lote já está sendo processado.");
  lotesEmProcessamento.add(importacaoId);
  try {
    return await processarConfirmacao(user, importacaoId);
  } finally {
    lotesEmProcessamento.delete(importacaoId);
  }
}

async function processarConfirmacao(
  user: AuthUser,
  importacaoId: number,
) {
  const { db } = await getDb();
  const rows = await db.select().from(schema.importacoes).where(eq(schema.importacoes.id, importacaoId)).limit(1);
  const importacao = rows[0];
  if (!importacao) throw new ApiError(404, "Importação não encontrada.");
  if (importacao.usuarioId !== user.id && !user.isAdmin) {
    throw new ApiError(403, "Importação de outro usuário.");
  }
  if (importacao.status !== "validado") throw new ApiError(409, "Este lote não está disponível para confirmação.");
  if (importacao.mapeamento?.versao !== 2) throw new ApiError(409, "Analise a planilha novamente para revisar o mapeamento atualizado.");

  const registros = await db
    .select()
    .from(schema.importacaoRegistros)
    .where(eq(schema.importacaoRegistros.importacaoId, importacaoId))
    .orderBy(schema.importacaoRegistros.linha);

  let importados = 0;
  let ignorados = 0;
  let erros = 0;
  const mensagens: string[] = [];

  for (const registro of registros) {
    const dados = registro.dados as unknown as LinhaAnalise;
    if (registro.status === "importado") {
      importados++;
      continue;
    }
    if (registro.status === "erro") {
      erros++;
      continue;
    }
    if (registro.status === "ignorado") {
      ignorados++;
      continue;
    }
    if (dados.status === "existente") {
      ignorados++;
      await db.update(schema.importacaoRegistros).set({ status: "ignorado", erro: "Registro já existente — não sobrescrito." }).where(eq(schema.importacaoRegistros.id, registro.id));
      continue;
    }
    try {
      const origem = { id: importacao.id, arquivo: importacao.arquivoNome, aba: dados.aba, linha: dados.linha, registroId: registro.id };
      if (importacao.tipo === "livro_caixa") {
        const empresaId = Number(dados.empresaId);
        const data = String(dados.data);
        const bruto = dados.dados as Record<string, string | null>;
        const existente = await db
          .select({ versao: schema.livroCaixa.versao, id: schema.livroCaixa.id })
          .from(schema.livroCaixa)
          .where(and(eq(schema.livroCaixa.empresaId, empresaId), eq(schema.livroCaixa.data, data)))
          .limit(1);
        if (existente[0]) {
          ignorados++;
          await db.update(schema.importacaoRegistros).set({ status: "ignorado", erro: "Registro já existente — não sobrescrito." }).where(eq(schema.importacaoRegistros.id, registro.id));
          continue;
        }
        await salvarCaixa(
          user,
          {
            empresaId,
            data,
            saldoInicial: bruto.saldoInicial ?? null,
            vendas: bruto.vendas ?? null,
            recebimentos: bruto.recebimentos ?? null,
            repasses: bruto.repasses ?? null,
            despesas: bruto.despesas ?? null,
            declarado: bruto.declarado ?? null,
            versao: null,
            observacoes: null,
            origemInfo: "excel",
          },
          null,
          { silencioso: true, importacao: origem },
        );
      } else {
        const empresaId = Number(dados.empresaId);
        const produtoId = Number(dados.produtoId);
        const data = String(dados.data);
        const bruto = dados.dados as Record<string, string | null>;
        const existente = await db
          .select({ versao: schema.conferenciasEstoque.versao, id: schema.conferenciasEstoque.id })
          .from(schema.conferenciasEstoque)
          .where(
            and(
              eq(schema.conferenciasEstoque.empresaId, empresaId),
              eq(schema.conferenciasEstoque.produtoId, produtoId),
              eq(schema.conferenciasEstoque.data, data),
            ),
          )
          .limit(1);
        if (existente[0]) {
          ignorados++;
          await db.update(schema.importacaoRegistros).set({ status: "ignorado", erro: "Registro já existente — não sobrescrito." }).where(eq(schema.importacaoRegistros.id, registro.id));
          continue;
        }
        await salvarEstoque(
          user,
          {
            empresaId,
            produtoId,
            data,
            estoqueFisico: bruto.fisico ?? null,
            estoqueSistema: bruto.sistema ?? null,
            observacoes: bruto.observacoes ?? null,
            versao: null,
            origemInfo: "excel",
          },
          null,
          { silencioso: true, importacao: origem },
        );
      }
      importados++;
    } catch (error) {
      const [gravado] = await db.select({ status: schema.importacaoRegistros.status }).from(schema.importacaoRegistros)
        .where(eq(schema.importacaoRegistros.id, registro.id));
      if (gravado?.status === "importado") {
        importados++;
        continue;
      }
      erros++;
      const mensagem = error instanceof ApiError ? error.message : "Erro ao importar linha.";
      mensagens.push(`Linha ${registro.linha} (${dados.aba}): ${mensagem}`);
      await db.update(schema.importacaoRegistros).set({ status: "erro", erro: mensagem }).where(eq(schema.importacaoRegistros.id, registro.id));
    }
  }

  const resumoAnterior = (importacao.resumo ?? {}) as Record<string, unknown>;
  await db
    .update(schema.importacoes)
    .set({
      status: "concluido",
      importados,
      ignorados,
      erros,
      concluidoEm: new Date(),
      resumo: { ...resumoAnterior, importados, ignorados, erros, mensagens: mensagens.slice(0, 50) },
    })
    .where(eq(schema.importacoes.id, importacaoId));

  await auditar({
    usuarioId: user.id,
    empresaId: (resumoAnterior.empresaId as number | null) ?? null,
    modulo: "importações",
    acao: "importacao_concluida",
    entidade: "importacao",
    entidadeId: importacaoId,
    valoresDepois: { importados, ignorados, erros },
  });

  return { importados, ignorados, erros, mensagens: mensagens.slice(0, 50) };
}

export async function reverterImportacao(user: AuthUser, importacaoId: number, justificativa: string) {
  const { db } = await getDb();
  return db.transaction(async (tx) => {
    const [importacao] = await tx.select().from(schema.importacoes).where(eq(schema.importacoes.id, importacaoId)).for("update");
    if (!importacao) throw new ApiError(404, "Importação não encontrada.");
    if (!user.isAdmin && importacao.usuarioId !== user.id) throw new ApiError(403, "Importação de outro usuário.");
    if (importacao.status !== "concluido") throw new ApiError(409, "Somente importações concluídas podem ser revertidas.");
    if (justificativa.trim().length < 5) throw new ApiError(400, "Informe a justificativa da reversão.");

    const ids = user.empresas.map(({ id }) => id);
    const caixa = schema.livroCaixa;
    const estoque = schema.conferenciasEstoque;
    const modulo = importacao.tipo === "livro_caixa" ? "caixa" : "estoque";
    const excluidos = modulo === "caixa"
      ? await tx.delete(caixa).where(and(
          eq(caixa.importacaoId, importacaoId), inArray(caixa.empresaId, ids), eq(caixa.versao, 1),
          sql`${caixa.fechamentoId} IS NULL`,
          sql`NOT EXISTS (SELECT 1 FROM divergencias d WHERE d.livro_caixa_id = ${caixa.id})`,
        )).returning({ empresaId: caixa.empresaId, data: caixa.data })
      : await tx.delete(estoque).where(and(
          eq(estoque.importacaoId, importacaoId), inArray(estoque.empresaId, ids), eq(estoque.versao, 1),
          sql`${estoque.fechamentoId} IS NULL`,
          sql`NOT EXISTS (SELECT 1 FROM divergencias d WHERE d.conferencia_estoque_id = ${estoque.id})`,
        )).returning({ empresaId: estoque.empresaId, data: estoque.data });

    const previsoes = schema.conferenciasPrevistas;
    for (const { empresaId, data } of excluidos) {
      await tx.update(previsoes).set({ concluidaEm: null }).where(and(
        eq(previsoes.empresaId, empresaId), eq(previsoes.modulo, modulo), eq(previsoes.data, data),
      ));
    }
    const removidos = excluidos.length;
    const bloqueados = Math.max(0, importacao.importados - removidos);
    await tx.update(schema.importacoes).set({ status: "revertido", revertidoEm: new Date() })
      .where(eq(schema.importacoes.id, importacaoId));
    await tx.insert(schema.logsAuditoria).values({
      usuarioId: user.id,
      empresaId: typeof importacao.resumo?.empresaId === "number" ? importacao.resumo.empresaId : null,
      modulo: "importações",
      acao: "importacao_revertida",
      entidade: "importacao",
      entidadeId: String(importacaoId),
      valoresAntes: { importados: importacao.importados },
      valoresDepois: { removidos, bloqueados },
      justificativa,
    });
    return { removidos, bloqueados };
  });
}

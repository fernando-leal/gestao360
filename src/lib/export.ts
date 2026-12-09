import * as XLSX from "xlsx";
import PDFDocument from "pdfkit";
import type { ReportData } from "./reports";

export type FormatoExport = "csv" | "xlsx" | "pdf";

function csvCell(valor: string | number) {
  const original = String(valor ?? "");
  const seguro = typeof valor === "string" && /^(?:\s*[=+\-@]|[\t\r\n])/.test(original)
    ? `'${original}` : original;
  const texto = seguro.replace(/"/g, '""');
  return /[";\r\n]/.test(texto) ? `"${texto}"` : texto;
}

function gerarCSV(report: ReportData): Buffer {
  const linhas: string[] = [];
  linhas.push(csvCell(report.sistema));
  linhas.push(csvCell(report.titulo));
  linhas.push(csvCell(`Período: ${report.periodo}`));
  linhas.push(csvCell(`Empresas: ${report.empresas}`));
  linhas.push(csvCell(`Gerado em: ${report.geradoEm} por ${report.usuario}`));
  linhas.push("");
  linhas.push("Resumo");
  for (const item of report.resumo) linhas.push(`${csvCell(item.label)};${csvCell(item.valor)}`);
  for (const tabela of report.tabelas) {
    linhas.push("");
    linhas.push(csvCell(tabela.titulo));
    linhas.push(tabela.headers.map(csvCell).join(";"));
    for (const row of tabela.rows) linhas.push(row.map(csvCell).join(";"));
  }
  return Buffer.from(`\uFEFF${linhas.join("\r\n")}`, "utf8");
}

function gerarXLSX(report: ReportData): Buffer {
  const wb = XLSX.utils.book_new();
  const meta: (string | number)[][] = [
    [report.sistema],
    [report.titulo],
    [`Período: ${report.periodo}`],
    [`Empresas: ${report.empresas}`],
    [`Gerado em: ${report.geradoEm} por ${report.usuario}`],
    [],
    ["Resumo", "Valor"],
    ...report.resumo.map((r) => [r.label, r.valor]),
    [],
  ];

  report.tabelas.forEach((tabela, indice) => {
    const aoa = [...meta, [tabela.titulo], tabela.headers, ...tabela.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = tabela.headers.map((h, i) => ({ wch: Math.max(12, Math.min(32, Math.max(h.length, ...tabela.rows.slice(0, 200).map((r) => String(r[i] ?? "").length)) + 2)) }));
    const nome = `${tabela.titulo.slice(0, 26).replace(/[\\/?*\[\]:]/g, " ")}${indice > 0 ? ` ${indice + 1}` : ""}`;
    XLSX.utils.book_append_sheet(wb, ws, nome || `Tabela ${indice + 1}`);
  });

  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return out;
}

function gerarPDF(report: ReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 32, bufferPages: true });
      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const larguraPagina = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      let y = doc.page.margins.top;

      doc.font("Helvetica-Bold").fontSize(15).fillColor("#0F172A").text(report.sistema, { continued: false });
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#1D4ED8").text(report.titulo);
      doc.moveDown(0.3);
      doc.font("Helvetica").fontSize(8).fillColor("#475569");
      doc.text(`Período: ${report.periodo}   ·   Empresas: ${report.empresas}`);
      doc.text(`Gerado em ${report.geradoEm} por ${report.usuario}`);
      doc.moveDown(0.5);

      doc.font("Helvetica-Bold").fontSize(9).fillColor("#0F172A").text("Resumo");
      doc.font("Helvetica").fontSize(8).fillColor("#334155");
      const resumoTexto = report.resumo.map((r) => `${r.label}: ${r.valor}`).join("    ·    ");
      doc.text(resumoTexto, { width: larguraPagina });
      doc.moveDown(0.7);

      for (const tabela of report.tabelas) {
        if (y > doc.page.height - 90) {
          doc.addPage();
          y = doc.page.margins.top;
        }
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#0F172A").text(tabela.titulo);
        doc.moveDown(0.3);

        const colunas = tabela.headers.length;
        const larguras = calcularLarguras(tabela.headers, tabela.rows, larguraPagina);
        const alturaLinha = 15;
        const x0 = doc.page.margins.left;

        const desenharCabecalho = () => {
          let x = x0;
          doc.rect(x0, doc.y, larguraPagina, alturaLinha).fill("#E2E8F0");
          const yCab = doc.y;
          doc.font("Helvetica-Bold").fontSize(7).fillColor("#0F172A");
          tabela.headers.forEach((h, i) => {
            doc.text(h, x + 2, yCab + 4, { width: larguras[i] - 4, align: tabela.align?.[i] ?? "left", lineBreak: false, ellipsis: true });
            x += larguras[i];
          });
          doc.y = yCab + alturaLinha;
        };

        desenharCabecalho();

        for (let r = 0; r < tabela.rows.length; r++) {
          if (doc.y + alturaLinha > doc.page.height - doc.page.margins.bottom - 20) {
            doc.addPage();
            y = doc.page.margins.top;
            doc.y = y;
            desenharCabecalho();
          }
          const linha = tabela.rows[r];
          const yLinha = doc.y;
          if (r % 2 === 1) doc.rect(x0, yLinha, larguraPagina, alturaLinha).fill("#F8FAFC");
          let x = x0;
          doc.font("Helvetica").fontSize(7).fillColor("#1E293B");
          linha.forEach((valor, i) => {
            doc.text(String(valor ?? ""), x + 2, yLinha + 4, {
              width: larguras[i] - 4,
              align: tabela.align?.[i] ?? "left",
              lineBreak: false,
              ellipsis: true,
            });
            x += larguras[i];
          });
          doc.y = yLinha + alturaLinha;
          void colunas;
        }
        doc.moveDown(0.8);
      }

      const paginas = doc.bufferedPageRange();
      for (let i = 0; i < paginas.count; i++) {
        doc.switchToPage(paginas.start + i);
        doc.font("Helvetica").fontSize(7).fillColor("#94A3B8");
        doc.text(
          `${report.sistema} · ${report.titulo} · Página ${i + 1} de ${paginas.count}`,
          doc.page.margins.left,
          doc.page.height - 24,
          { width: larguraPagina, align: "center", lineBreak: false },
        );
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

function calcularLarguras(headers: string[], rows: (string | number)[][], larguraTotal: number) {
  const pesos = headers.map((h, i) => {
    const amostra = rows.slice(0, 80).map((r) => String(r[i] ?? ""));
    const maior = Math.max(h.length, ...amostra.map((v) => v.length), 4);
    return Math.max(6, Math.min(40, maior));
  });
  const soma = pesos.reduce((a, b) => a + b, 0);
  return pesos.map((p) => (p / soma) * larguraTotal);
}

export async function gerarArquivo(report: ReportData, formato: FormatoExport) {
  if (formato === "csv") {
    return { buffer: gerarCSV(report), contentType: "text/csv; charset=utf-8", extensao: "csv" };
  }
  if (formato === "xlsx") {
    return {
      buffer: gerarXLSX(report),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      extensao: "xlsx",
    };
  }
  return { buffer: await gerarPDF(report), contentType: "application/pdf", extensao: "pdf" };
}

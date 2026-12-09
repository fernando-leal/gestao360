import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError, assertEmpresa, getRequestIp, hasPermission, withApi, type AuthUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

type Contexto = { params: Promise<{ id: string }> };

async function autorizar(user: AuthUser, contexto: Contexto) {
  const id = Number((await contexto.params).id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError(404, "Divergência não encontrada.");
  const { db } = await getDb();
  const [divergencia] = await db.select({ empresaId: schema.divergencias.empresaId })
    .from(schema.divergencias).where(eq(schema.divergencias.id, id));
  if (!divergencia) throw new ApiError(404, "Divergência não encontrada.");
  assertEmpresa(user, divergencia.empresaId);
  return { db, id, empresaId: divergencia.empresaId };
}

function pastaAnexos() {
  return path.resolve(process.env.UPLOAD_DIR ?? ".data/uploads", "evidencias");
}

function identificarMime(bytes: Buffer) {
  if (bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) return "application/pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return "image/jpeg";
  if (bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

export async function GET(req: Request, contexto: Contexto) {
  return withApi(req, "divergencias.ver", async (user) => {
    const { db, id } = await autorizar(user, contexto);
    const anexos = schema.anexos;
    const filtro = and(eq(anexos.entidade, "divergencia"), eq(anexos.entidadeId, id));
    const download = new URL(req.url).searchParams.get("download");
    if (download === null) {
      const itens = await db.select({
        id: anexos.id, nome: anexos.nomeOriginal, criadoEm: anexos.criadoEm,
      }).from(anexos).where(filtro).orderBy(desc(anexos.id));
      return { itens };
    }
    const anexoId = Number(download);
    if (!Number.isSafeInteger(anexoId) || anexoId <= 0) throw new ApiError(404, "Anexo não encontrado.");
    const [anexo] = await db.select().from(anexos).where(and(filtro, eq(anexos.id, anexoId)));
    if (!anexo || !/^[\da-f-]{36}$/.test(anexo.arquivo)) throw new ApiError(404, "Anexo não encontrado.");
    const arquivo = await readFile(path.join(pastaAnexos(), anexo.arquivo)).catch(() => null);
    if (!arquivo) throw new ApiError(404, "Arquivo indisponível.");
    return new Response(new Uint8Array(arquivo), { headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": anexo.mime,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(anexo.nomeOriginal).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
    } });
  });
}

export async function POST(req: Request, contexto: Contexto) {
  return withApi(req, "anexos.enviar", async (user) => {
    if (!hasPermission(user, "divergencias.ver")) throw new ApiError(403, "Sem acesso a divergências.");
    const { db, id, empresaId } = await autorizar(user, contexto);
    const settings = await getSettings();
    const limite = Math.min(25, settings["anexos.tamanho_max_mb"]) * 1024 * 1024;
    if (Number(req.headers.get("content-length")) > limite + 64 * 1024) throw new ApiError(413, "Anexo acima do limite.");
    const form = await req.formData().catch(() => null);
    const arquivo = form?.get("arquivo");
    if (!(arquivo instanceof File) || !arquivo.size) throw new ApiError(400, "Selecione um arquivo.");
    if (arquivo.size > limite) throw new ApiError(413, "Anexo acima do limite.");
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    const mime = identificarMime(bytes);
    if (!mime || !settings["anexos.tipos_permitidos"].includes(mime)) throw new ApiError(400, "Envie um PDF ou imagem PNG, JPEG ou WebP válida.");
    const nome = arquivo.name.replace(/[/\\\u0000-\u001f]/g, "_").trim().slice(0, 180) || "Evidência";
    const chave = randomUUID();
    const pasta = pastaAnexos();
    await mkdir(pasta, { recursive: true });
    const caminho = path.join(pasta, chave);
    await writeFile(caminho, bytes, { flag: "wx" });
    try {
      const anexo = await db.transaction(async (tx) => {
        const [registro] = await tx.insert(schema.anexos).values({
          entidade: "divergencia", entidadeId: id, nomeOriginal: nome, arquivo: chave, mime, tamanho: bytes.length, criadoPor: user.id,
        }).returning({ id: schema.anexos.id, nome: schema.anexos.nomeOriginal, criadoEm: schema.anexos.criadoEm });
        await tx.insert(schema.logsAuditoria).values({
          usuarioId: user.id, empresaId, modulo: "divergências", acao: "evidencia_anexada", entidade: "divergencia",
          entidadeId: String(id), valoresDepois: { anexoId: registro.id, nome, mime }, ip: getRequestIp(req),
        });
        return registro;
      });
      return { anexo };
    } catch (error) {
      await unlink(caminho).catch(() => undefined);
      throw error;
    }
  });
}

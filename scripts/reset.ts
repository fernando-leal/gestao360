import fs from "node:fs";
import path from "node:path";

const dataDir = path.resolve(process.cwd(), process.env.DATABASE_DIR ?? ".data/gestao360");
const uploadsDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR ?? ".data/uploads");
if (process.env.NODE_ENV === "production") {
  console.error("Reset bloqueado em produção. Use backup/restauração.");
  process.exit(1);
}
for (const dir of [dataDir, uploadsDir]) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}
console.log("Banco e anexos de desenvolvimento removidos.");

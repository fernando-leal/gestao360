import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { withApi } from "@/lib/auth";

const schemaBody = z.object({ tema: z.enum(["light", "dark"]) });

export async function POST(req: Request) {
  return withApi(req, null, async (user) => {
    const body = await req.json().catch(() => null);
    const parsed = schemaBody.safeParse(body);
    if (!parsed.success) return Response.json({ erro: "Tema inválido." }, { status: 400 });
    const { db } = await getDb();
    await db.update(schema.usuarios).set({ tema: parsed.data.tema }).where(eq(schema.usuarios.id, user.id));
    return { ok: true };
  });
}

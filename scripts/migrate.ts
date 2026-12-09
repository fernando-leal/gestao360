import { getDb } from "../src/db";

async function main() {
  const { client } = await getDb();
  const result = await client.query<{ id: string; applied_at: string }>(
    "SELECT id, applied_at FROM _migrations ORDER BY id",
  );
  console.log("Migrations aplicadas:");
  for (const row of result.rows) {
    console.log(` - ${row.id} (${row.applied_at})`);
  }
  await client.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

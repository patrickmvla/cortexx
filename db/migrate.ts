import "dotenv/config";
import postgres from "postgres";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

async function main() {
  const dbUrl = process.env.DATABASE_URL;

  if (!dbUrl) {
    console.error("Error: DATABASE_URL environment variable is not set.");
    process.exit(1);
  }

  const db = postgres(dbUrl, { max: 1 });


  const __dirname = dirname(fileURLToPath(import.meta.url));
  const migrationsDir = join(__dirname, "migrations");


  try {
    const files = await readdir(migrationsDir);
    const sqlFiles = files.filter((file) => file.endsWith(".sql")).sort();

    console.log("Found migration files:", sqlFiles);

    for (const file of sqlFiles) {
      console.log(`Applying migration: ${file}`);
      const filePath = join(migrationsDir, file);
      const sqlContent = await readFile(filePath, "utf-8");

      await db.begin(async (sql) => {
        await sql.unsafe(sqlContent);
      });
      console.log(`Successfully applied ${file}`);
    }

    console.log("All migrations ran successfully!");
    await db.end();
    process.exit(0);
  } catch (error) {
    console.error("Error running migrations:", error);
    await db.end();
    process.exit(1);
  }
}

main();
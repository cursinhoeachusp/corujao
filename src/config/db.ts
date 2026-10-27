import type { PoolClient } from "pg";
import { Pool } from "pg";

// ---------------------------------------------------------------------------
// Conexao com o Postgres (banco atenadados)
//
// Variaveis de ambiente (ver .env.example e compose.yaml):
//   DB_HOST          host do banco (no docker compose: "atenadados")
//   DB_PORT          porta (padrao 5432)
//   DB_NAME          nome do banco
//   DB_APP_USER      usuario da aplicacao (nao o admin)
//   DB_APP_PASSWORD  senha do usuario da aplicacao
// ---------------------------------------------------------------------------

const VARIAVEIS_OBRIGATORIAS = [
  "DB_HOST",
  "DB_NAME",
  "DB_APP_USER",
  "DB_APP_PASSWORD",
] as const;

const ausentes = VARIAVEIS_OBRIGATORIAS.filter((nome) => !process.env[nome]);
if (ausentes.length > 0) {
  throw new Error(
    `Variaveis de ambiente do banco ausentes: ${ausentes.join(", ")}`,
  );
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_APP_USER,
  password: process.env.DB_APP_PASSWORD,
});

pool.on("error", (erro) => {
  console.error("Erro inesperado em uma conexao ociosa do Postgres:", erro);
});

export { pool };

export async function executarTransacao<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

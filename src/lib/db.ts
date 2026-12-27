import { Pool, PoolClient, QueryResult, QueryResultRow } from "pg";

declare global {
  var __fqhPgPool: Pool | undefined;
}

function resolveSslOption(
  connectionString: string
): boolean | { rejectUnauthorized: boolean } {
  const explicit = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (explicit === "false" || explicit === "0" || explicit === "disable") {
    return false;
  }
  if (explicit === "true" || explicit === "1" || explicit === "require") {
    return { rejectUnauthorized: false };
  }

  try {
    const parsed = new URL(connectionString);
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    if (sslMode === "disable") return false;
    if (sslMode === "require" || sslMode === "verify-full" || sslMode === "verify-ca") {
      return { rejectUnauthorized: sslMode !== "require" };
    }

    const host = parsed.hostname.toLowerCase();
    const isPrivateHost =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "db" ||
      host === "postgres" ||
      host === "host.docker.internal" ||
      host.endsWith(".internal") ||
      host.endsWith(".local");
    return isPrivateHost ? false : { rejectUnauthorized: false };
  } catch {
    const isLocal =
      connectionString.includes("localhost") ||
      connectionString.includes("127.0.0.1");
    return isLocal ? false : { rejectUnauthorized: false };
  }
}

function getPool(): Pool {
  if (!global.__fqhPgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is not set");
    }
    global.__fqhPgPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      ssl: resolveSslOption(connectionString),
    });
  }
  return global.__fqhPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export function getPgPool(): Pool {
  return getPool();
}

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const SUPABASE_DIR = path.resolve(__dirname, '..');

/** An in-memory Postgres with every migration applied. */
export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(readFileSync(path.join(__dirname, 'supabase-stub.sql'), 'utf8'));
  const dir = path.join(SUPABASE_DIR, 'migrations');
  for (const file of readdirSync(dir).sort()) {
    await db.exec(readFileSync(path.join(dir, file), 'utf8'));
  }
  return db;
}

type Row = Record<string, unknown>;
interface Result {
  data: unknown;
  error: { message: string; code?: string } | null;
}

function literal(value: unknown): unknown {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? JSON.stringify(value)
    : value;
}

/** Only the query shapes that the tested Edge Functions use. */
class Query implements PromiseLike<Result> {
  private readonly where: string[] = [];
  private readonly params: unknown[] = [];
  private patch: Row | null = null;
  private single = false;

  constructor(
    private readonly db: PGlite,
    private readonly table: string,
  ) {}

  select() {
    return this;
  }
  update(patch: Row) {
    this.patch = patch;
    return this;
  }
  private filter(sql: string, value: unknown) {
    this.params.push(value);
    this.where.push(sql.replace('?', `$${this.params.length}`));
    return this;
  }
  eq(column: string, value: unknown) {
    return this.filter(`"${column}" = ?`, value);
  }
  neq(column: string, value: unknown) {
    return this.filter(`"${column}" <> ?`, value);
  }
  in(column: string, values: unknown[]) {
    return this.filter(`"${column}" = any(?)`, values);
  }
  maybeSingle() {
    this.single = true;
    return this;
  }

  private async run(): Promise<Result> {
    const condition = this.where.join(' and ');
    let sql = `select t.* from public.${this.table} t where ${condition}`;
    if (this.table === 'products') {
      sql = `select t.*, (select to_jsonb(c) from public.categories c where c.id = t.category_id) as categories
             from public.products t where ${condition}`;
    }
    if (this.patch) {
      const sets = Object.entries(this.patch).map(([column, value]) => {
        this.params.push(literal(value));
        return `"${column}" = $${this.params.length}`;
      });
      sql = `update public.${this.table} set ${sets.join(', ')} where ${condition} returning *`;
    }
    return attempt(async () => {
      const { rows } = await this.db.query<Row>(sql, this.params);
      return this.single ? (rows[0] ?? null) : rows;
    });
  }

  then<A = Result, B = never>(
    onDone?: ((value: Result) => A | PromiseLike<A>) | null,
    onFail?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(onDone, onFail);
  }
}

async function attempt(work: () => Promise<unknown>): Promise<Result> {
  try {
    return { data: await work(), error: null };
  } catch (err) {
    const { message, code } = err as { message: string; code?: string };
    return { data: null, error: { message, code } };
  }
}

/** Stands in for the supabase-js service_role client, backed by the test database. */
export function createTestClient(db: PGlite) {
  return {
    // In tests, a user's bearer token is their id
    auth: {
      getUser: async (token: string) => {
        const { rows } = await db.query('select id from auth.users where id::text = $1', [token]);
        return { data: { user: rows[0] ?? null }, error: null };
      },
    },
    from: (table: string) => new Query(db, table),
    rpc: (name: string, args: Row) =>
      attempt(async () => {
        const keys = Object.keys(args);
        const call = keys.map((key, i) => `${key} => $${i + 1}`).join(', ');
        return db.transaction(async (tx) => {
          await tx.exec('set local role service_role');
          const { rows } = await tx.query<{ result: unknown }>(
            `select public.${name}(${call}) as result`,
            Object.values(args).map((v) => (Array.isArray(v) ? JSON.stringify(v) : literal(v))),
          );
          return rows[0]!.result;
        });
      }),
  };
}

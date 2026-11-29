import type { PGlite } from '@electric-sql/pglite'
import seed from './browser-workspace.sql?raw'

const migrations = import.meta.glob<string>('../../supabase/migrations/*.sql', { eager: true, import: 'default', query: '?raw' })
const browserUserId = '40000000-0000-4000-8000-000000000001'

export async function initializeBrowserWorkspace(db: PGlite) {
  await db.exec('reset role')
  await db.transaction(async tx => {
    await tx.exec(`
      create schema if not exists nexo_install;
      revoke all on schema nexo_install from public;
      create table if not exists nexo_install.applied (name text primary key);
    `)
    const installed = await tx.query<{ name: string }>('select name from nexo_install.applied')
    const applied = new Set(installed.rows.map(row => row.name))
    async function apply(name: string, sql: string) {
      if (applied.has(name)) return
      await tx.exec(sql)
      await tx.query('insert into nexo_install.applied(name) values ($1)', [name])
    }
    await apply('browser-auth-v1', `
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema auth to authenticated;
    `)
    for (const path of Object.keys(migrations).sort()) await apply(path.split('/').at(-1)!, migrations[path]!)
    await apply('browser-seed-v1', seed)
  })
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [browserUserId])
  await db.exec('set role authenticated')
}

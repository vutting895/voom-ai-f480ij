import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../supabase/migrations/20261129_tenant_rls.sql", import.meta.url), "utf8");
const schema = await readFile(new URL("../supabase-schema.sql", import.meta.url), "utf8");

test("migration removes permissive policies and scopes tables to authenticated owners", () => {
  assert.doesNotMatch(migration, /using\s*\(\s*true\s*\)/i);
  assert.match(migration, /owner_id\s*=\s*auth\.uid\(\)/i);
  assert.match(migration, /voom_document_chunks_owner_access/i);
  assert.match(migration, /from anon/i);
  assert.match(migration, /to authenticated/i);
});

test("schema requires ownership and uses invoker-secured retrieval functions", () => {
  assert.match(schema, /owner_id uuid not null references auth\.users/i);
  assert.match(schema, /security invoker/i);
  assert.doesNotMatch(schema, /create policy\s+["']Allow all["']/i);
});

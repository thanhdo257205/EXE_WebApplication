import { test } from 'node:test';
import assert from 'node:assert/strict';
import { database, initializeLocal, execute, all, scalar, uuid } from '../src/db.ts';
import { initializeRbac } from '../src/rbac.ts';
import { retireAssistant } from '../src/retire-assistant.ts';

test('retireAssistant drops assistant tables and strips stored assistant grants', async t => {
  const db = database('file::memory:'); t.after(() => db.close());
  await initializeLocal(db);
  await initializeRbac(db);
  // Recreate the tables a database written before the retirement would still carry.
  for (const table of ['assistant_settings', 'assistant_usage_daily', 'assistant_credentials', 'assistant_credentials_next', 'assistant_prompt', 'assistant_prompt_requests']) {
    await execute(db, `CREATE TABLE ${table} (id TEXT)`);
  }
  const co = uuid(), legacy = uuid(), clean = uuid();
  for (const id of [co, legacy, clean]) await execute(db, "INSERT INTO app_users(id,email,display_name,role) VALUES (?,?,?,'ADMIN')", [id, id + '@example.test', 'A']);
  await execute(db, 'INSERT INTO admin_permission_sets(user_id,permissions,version) VALUES (?,?,1)', [co, JSON.stringify(['assistant:read', 'assistant:keys:manage', 'cards:update'])]);
  await execute(db, 'INSERT INTO admin_permission_sets(user_id,permissions,version) VALUES (?,?,1)', [legacy, JSON.stringify(['assistant:read'])]);
  await execute(db, 'INSERT INTO admin_permission_sets(user_id,permissions,version) VALUES (?,?,1)', [clean, JSON.stringify(['content:read', 'cards:update'])]);

  await retireAssistant(db);
  assert.deepEqual(await all(db, "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'assistant%'"), []);
  const rows = new Map((await all(db, 'SELECT user_id,permissions,version FROM admin_permission_sets')).map(row => [row.user_id as string, row]));
  assert.deepEqual(JSON.parse(rows.get(co)!.permissions), ['content:read', 'cards:update']);
  assert.equal(rows.get(co)!.version, 2);
  assert.deepEqual(JSON.parse(rows.get(legacy)!.permissions), []);
  assert.equal(rows.get(legacy)!.version, 2);
  // A set without assistant grants is left untouched.
  assert.deepEqual(JSON.parse(rows.get(clean)!.permissions), ['content:read', 'cards:update']);
  assert.equal(rows.get(clean)!.version, 1);

  // Idempotent: a later boot does not bump versions again.
  await retireAssistant(db);
  assert.equal(await scalar(db, 'SELECT version FROM admin_permission_sets WHERE user_id=?', [co]), 2);
  assert.equal(await scalar(db, 'SELECT version FROM admin_permission_sets WHERE user_id=?', [legacy]), 2);
});

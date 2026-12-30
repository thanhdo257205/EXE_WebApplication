import type { Client } from '@libsql/client';
import { all, execute, now, transaction } from './db.ts';
import { normalizePermissions } from './rbac-policy.ts';

/**
 * The AI assistant feature was retired. Existing databases may still hold its tables and stored
 * assistant:* permission grants, so every boot drops the tables and strips those grants from the
 * remaining admin permission sets. Both steps are idempotent and safe to run on fresh databases.
 */
const RETIRED_TABLES = [
  'assistant_prompt_requests',
  'assistant_prompt',
  'assistant_credentials_next',
  'assistant_credentials',
  'assistant_usage_daily',
  'assistant_settings',
];

export async function retireAssistant(db: Client): Promise<void> {
  for (const table of RETIRED_TABLES) await execute(db, `DROP TABLE IF EXISTS ${table}`);
  await transaction(db, async tx => {
    const rows = await all(tx, 'SELECT user_id,permissions FROM admin_permission_sets');
    for (const row of rows) {
      let parsed: unknown;
      try { parsed = JSON.parse(String(row.permissions)); } catch { continue; }
      if (!Array.isArray(parsed) || !parsed.some(value => typeof value === 'string' && value.startsWith('assistant:'))) continue;
      const cleaned = normalizePermissions(parsed.filter((value): value is string => typeof value === 'string'));
      await execute(tx, 'UPDATE admin_permission_sets SET permissions=?,version=version+1,updated_at=? WHERE user_id=?',
        [JSON.stringify(cleaned), now(), row.user_id]);
    }
  });
}

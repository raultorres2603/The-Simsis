import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { expiredBackups, missingInBackup } from './database.mjs';
import { databaseUrl } from './databaseUrl.mjs';

test('keeps the newest copies of each kind and never touches the other kind', () => {
  const day = (kind, number) => `${kind}-202701${String(number).padStart(2, '0')}031700`;
  const daily = Array.from({ length: 16 }, (_item, index) => day('daily', index + 1));
  const release = [`${day('backup', 1)}-v0.1.0`];
  const names = [...daily, ...release, 'main'].reverse();
  assert.deepEqual(expiredBackups(names, 'daily'), [day('daily', 1), day('daily', 2)]);
  assert.deepEqual(expiredBackups(names, 'backup'), []);
});

test('a copy without accounts or without tables is refused', () => {
  const folder = mkdtempSync(join(tmpdir(), 'simsis-backup-test-'));
  try {
    const files = ['schema.sql', 'data.sql', 'history_data.sql'];
    files.forEach((file) => writeFileSync(join(folder, file), ''));
    const missing = missingInBackup(folder);
    assert.equal(missing.length, 5);
    assert.ok(missing.includes('data.sql: COPY "auth"."users"'));
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('the address keeps a strange password whole and only goes to Supabase', () => {
  const password = 'a/b@c:d#e?f%g';
  const access = { projectRef: 'abc', password, host: 'aws-1-eu-west-3.pooler.supabase.com' };
  const url = new URL(databaseUrl(access));
  assert.equal(decodeURIComponent(url.password), password);
  assert.equal(url.hostname, access.host);
  assert.equal(url.username, 'postgres.abc');
  for (const host of ['example.com', 'pooler.supabase.com.example.com', 'x@evil.com']) {
    assert.throws(() => databaseUrl({ ...access, host }), /not a pooler/);
  }
});

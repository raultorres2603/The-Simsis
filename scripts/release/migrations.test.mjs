import assert from 'node:assert/strict';
import test from 'node:test';
import {
  approvalProblems,
  destructiveChanges,
  planMigrations,
  withApprovals,
} from './migrations.mjs';

const migration = (version, destructive = []) => ({ version, name: 'x', destructive });

test('finds what loses data or breaks the previous version', () => {
  const cases = {
    'drop table public.a;': 'drops a table',
    'alter table a\n  drop column b;': 'drops a column',
    'alter table a rename column b to c;': 'renames something',
    'alter table a alter column b type text;': 'changes the type of a column',
    'truncate public.a;': 'truncates a table',
    'delete from public.a where b;': 'deletes rows',
    'do $$ begin delete from public.a; end $$;': 'deletes rows',
    'drop function public.f(uuid);': 'drops a function',
    'alter table t drop c;': 'drops a column',
    'alter table t drop if exists c;': 'drops a column',
    'alter table t rename a to b;': 'renames something',
    'alter table t alter "My column" type text;': 'changes the type of a column',
    'alter table t alter column b set not null;': 'makes a value mandatory',
    'do $$ begin truncate a; end $$;': 'truncates a table',
    'do language plpgsql $$ begin delete from a; end $$;': 'deletes rows',
  };
  for (const [sql, expected] of Object.entries(cases)) {
    assert.deepEqual(destructiveChanges(sql), [expected], sql);
  }
});

test('leaves alone what only adds, comments, text and bodies of functions', () => {
  const harmless = [
    'alter table a add column b int;',
    '-- drop table a;',
    '/* drop table a; */ select 1;',
    "comment on table a is 'drop table';",
    'create function f() returns void language sql as $$ delete from a $$;',
    'create function f() returns void language sql as $body$ truncate a; $body$;',
    'revoke truncate, references on table a from authenticated;',
    'drop policy p on a;',
    'alter table a drop constraint c, add constraint c check (b > 0);',
    'alter table a alter column b drop not null, alter column b drop default;',
    'create trigger t before update or truncate on a execute function f();',
  ];
  harmless.forEach((sql) => assert.deepEqual(destructiveChanges(sql), [], sql));
});

test('a destructive migration needs a reason and an approval needs its migration', () => {
  const migrations = [migration('1'), migration('2', ['drops a table'])];
  assert.equal(approvalProblems(migrations, {}).length, 1);
  assert.equal(approvalProblems(migrations, { 2: ' ' }).length, 1);
  assert.deepEqual(approvalProblems(migrations, { 2: 'reason' }), []);
  assert.equal(approvalProblems(migrations, { 2: 'reason', 3: 'reason' }).length, 1);
});

test('what is listed by hand counts as destructive', () => {
  assert.deepEqual(withApprovals(migration('1'), {}).destructive, []);
  assert.equal(withApprovals(migration('1'), { 1: 'reason' }).destructive.length, 1);
});

test('applies only what is missing, and stops at a history it does not know', () => {
  const local = ['1', '2', '3'].map((version) => migration(version));
  const versions = (applied) => planMigrations(local, applied).map(({ version }) => version);
  assert.deepEqual(versions([]), ['1', '2', '3']);
  assert.deepEqual(versions(['1', '2']), ['3']);
  assert.deepEqual(versions(['1', '2', '3']), []);
  assert.throws(() => versions(['1', '9']), /Drift/);
  assert.throws(() => versions(['1', '3']), /Out of order/);
});

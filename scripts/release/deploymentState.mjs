import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** What this deployment did so far. Each step of the workflow is another process. */
export function createStateFile(directory) {
  const file = join(directory, 'state.json');
  const read = () =>
    existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { attempted: [] };
  return {
    read,
    update(changes) {
      mkdirSync(directory, { recursive: true });
      writeFileSync(file, `${JSON.stringify({ ...read(), ...changes }, null, 2)}\n`);
    },
  };
}

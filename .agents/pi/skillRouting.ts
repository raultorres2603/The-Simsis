/** Which skills a change calls for, by the files it touches. `AGENTS.md` has the same list. */

interface Route {
  skill: string;
  matches: (path: string) => boolean;
}

const isTest = (path: string): boolean => /\.(?:test|testutil)\.\w+$/.test(path);
const isCode = (path: string): boolean =>
  /^(?:apps|packages|scripts|supabase|\.agents\/pi)\/.*\.(?:tsx?|mjs|sql|py|sh)$/.test(path);
const isScene = (path: string): boolean =>
  /^apps\/web\/src\/game\/.*\.tsx?$/.test(path) && !isTest(path);
const isInterface = (path: string): boolean =>
  /^apps\/web\/src\/(?:ui|styles)\/.*\.(?:tsx|css)$/.test(path) && !isTest(path);

export const ROUTES: readonly Route[] = [
  { skill: 'safe-code-change', matches: isCode },
  { skill: 'maintainable-code', matches: isCode },
  { skill: 'threejs-rendering', matches: isScene },
  { skill: 'browser-fps-benchmarks', matches: isScene },
  { skill: 'frontend-design', matches: isInterface },
  { skill: 'supabase-postgres', matches: (path) => /^supabase\/.*\.sql$/.test(path) },
];

/** Names of the skills whose instructions appear in a path, a command or an expanded prompt. */
export function skillsIn(text: string): string[] {
  const names = text.matchAll(/skills\/([\w-]+)\/SKILL\.md|<skill name="([\w-]+)"/g);
  return [...names].map((match) => match[1] ?? match[2] ?? '');
}

export function missingSkills(paths: readonly string[], known: ReadonlySet<string>): string[] {
  return ROUTES.filter((route) => !known.has(route.skill) && paths.some(route.matches)).map(
    (route) => route.skill,
  );
}

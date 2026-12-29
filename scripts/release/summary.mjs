const listOr = (items, empty) => (items?.length ? items.join(', ') : empty);

/** Markdown for the page of the run. Holds only what `state.json` has, which is public. */
export function createSummary(state, { status, runUrl }) {
  if (!state.version) return `## Production: ${status}\n\nNothing was changed. ${runUrl}\n`;
  const { config, deployed = {}, live = {}, restore } = state;
  const checks = Object.entries(state.smoke ?? {}).flatMap(([scope, results]) =>
    results.map(
      ({ name, ok, detail }) =>
        `| ${scope} | ${name} | ${ok ? 'pass' : 'FAIL'} | ${detail ?? ''} |`,
    ),
  );
  const rows = [
    ['Operation', state.kind === 'rollback' ? 'rollback' : 'release'],
    ['Status', status],
    ['Version', state.version],
    ['Commit', state.commit],
    ['Run', runUrl],
    ['Started', state.startedAt],
    ['Web', `${config.webOrigin} (deployment ${deployed.web ?? 'not changed'})`],
    ['API', `${config.apiUrl} (version ${deployed.api ?? 'not changed'})`],
    [
      'Game server',
      `${config.gameServerUrl} (version ${deployed['game-server'] ?? 'not changed'})`,
    ],
    [
      'Before',
      `web ${live.web ?? '-'}, API ${live.api ?? '-'}, game ${live['game-server'] ?? '-'}`,
    ],
    ['Migrations applied', listOr(state.appliedMigrations, 'none')],
    ['Database backup', state.backup ?? 'not needed'],
    [
      'Recovery',
      restore ? `${restore.status} ${restore.reason ?? restore.version ?? ''}` : 'not needed',
    ],
  ];
  return [
    `## Production ${state.version}: ${status}`,
    '',
    '| | |',
    '| --- | --- |',
    ...rows.map(([name, value]) => `| ${name} | ${value} |`),
    '',
    '| Phase | Check | Result | Detail |',
    '| --- | --- | --- | --- |',
    ...checks,
    '',
  ].join('\n');
}

import { requestJson } from './http.mjs';

const PAGE_SIZE = 100;
const RECORDS_AUTHOR = 'github-actions[bot]';

/** The part of the GitHub API that a release needs. `repository` is `owner/name`. */
export function createGitHub({ token, repository, api = 'https://api.github.com' }) {
  const headers = {
    authorization: `Bearer ${token}`,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
  };
  const call = async (path, options = {}) =>
    (await requestJson(`${api}/repos/${repository}${path}`, { headers, ...options })).json;

  async function* deployments() {
    for (let page = 1; ; page += 1) {
      const query = `environment=production&per_page=${PAGE_SIZE}&page=${page}`;
      const list = await call(`/deployments?${query}`);
      yield* list;
      if (list.length < PAGE_SIZE) return;
    }
  }

  return {
    async release(tag) {
      const release = await call(`/releases/tags/${encodeURIComponent(tag)}`);
      return { ...release, author: release.author?.login };
    },

    tagCommit: async (tag) =>
      (await call(`/commits/${encodeURIComponent(`refs/tags/${tag}`)}`)).sha,

    /** Whether `ancestor` is in the history of `descendant`, a branch or a commit. */
    async isAncestor(ancestor, descendant) {
      const range = `${ancestor}...${encodeURIComponent(descendant)}`;
      const { status } = await call(`/compare/${range}?per_page=1`);
      return status === 'ahead' || status === 'identical';
    },

    /** CI of the push to `main` of this very commit. */
    async passedCi(commit) {
      const query = `head_sha=${commit}&branch=main&event=push&status=success&per_page=1`;
      return (await call(`/actions/workflows/ci.yml/runs?${query}`)).total_count > 0;
    },

    /** What the pipeline wrote about each deployment, newest first. */
    async records() {
      const records = [];
      for await (const { id, payload, creator } of deployments()) {
        const record = typeof payload === 'string' ? JSON.parse(payload || '{}') : payload;
        if (record?.schema === 1 && creator?.login === RECORDS_AUTHOR) records.push({ id, record });
      }
      return records.sort((a, b) => b.id - a.id).map(({ record }) => record);
    },

    /** The payload of a deployment cannot change later, so it is written with all its data. */
    async createRecord(record) {
      const { id } = await call('/deployments', {
        method: 'POST',
        body: {
          ref: record.commit,
          task: `simsis-${record.kind}`,
          environment: 'production',
          production_environment: true,
          auto_merge: false,
          required_contexts: [],
          description: `${record.kind} ${record.version}`,
          payload: { schema: 1, ...record },
        },
      });
      return id;
    },

    setStatus: (id, state, { logUrl, environmentUrl } = {}) =>
      call(`/deployments/${id}/statuses`, {
        method: 'POST',
        body: { state, log_url: logUrl, environment_url: environmentUrl },
      }),
  };
}

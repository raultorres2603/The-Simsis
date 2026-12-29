import { requestJson } from './http.mjs';

const API = 'https://api.cloudflare.com/client/v4';

/** The part of the Cloudflare API that a release needs. Uploads are made by Wrangler. */
export function createCloudflare({ token, accountId, pagesProject, api = API }) {
  const headers = { authorization: `Bearer ${token}` };
  const account = `${api}/accounts/${accountId}`;
  const project = `${account}/pages/projects/${pagesProject}`;
  const call = async (url, options = {}) => {
    const { status, json } = await requestJson(url, { headers, ...options });
    return status === 404 ? null : json.result;
  };

  return {
    account: () => call(account),
    /** `name` of `name.workers.dev`. Null when the account has not chosen one. */
    workersSubdomain: async () =>
      (await call(`${account}/workers/subdomain`, { allow: [404] }))?.subdomain ?? null,
    pagesProject: () => call(project, { allow: [404] }),
    createPagesProject: () =>
      call(`${account}/pages/projects`, {
        method: 'POST',
        body: { name: pagesProject, production_branch: 'main' },
      }),
    previewDeployments: () => call(`${project}/deployments?env=preview&per_page=1`),

    /** Version that receives the traffic. Null when the Worker does not exist yet. */
    async workerVersion(name) {
      const url = `${account}/workers/scripts/${name}/deployments`;
      const result = await call(url, { allow: [404] });
      return result?.deployments?.[0]?.versions?.[0]?.version_id ?? null;
    },
    restoreWorker: (name, versionId, message) =>
      call(`${account}/workers/scripts/${name}/deployments`, {
        method: 'POST',
        body: {
          strategy: 'percentage',
          versions: [{ version_id: versionId, percentage: 100 }],
          annotations: { 'workers/message': message },
        },
      }),

    pagesDeployment: async () =>
      (await call(project, { allow: [404] }))?.canonical_deployment?.id ?? null,
    restorePages: (deploymentId) =>
      call(`${project}/deployments/${deploymentId}/rollback`, { method: 'POST' }),
  };
}

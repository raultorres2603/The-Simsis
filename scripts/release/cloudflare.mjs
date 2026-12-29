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

    /** Whether Cloudflare still has a version, before anything moves to it. */
    hasWorkerVersion: async (name, id) =>
      (await call(`${account}/workers/scripts/${name}/versions/${id}`, { allow: [404] })) !== null,
    hasPagesDeployment: async (id) =>
      (await call(`${project}/deployments/${id}`, { allow: [404] })) !== null,

    /** Version that receives the traffic. Null when the Worker does not exist yet. */
    async workerVersion(name) {
      const url = `${account}/workers/scripts/${name}/deployments`;
      const result = await call(url, { allow: [404] });
      return result?.deployments?.[0]?.versions?.[0]?.version_id ?? null;
    },
    restoreWorker: (name, versionId, message) =>
      // Each release uploads the secret again, and Cloudflare refuses to go back across a change of
      // a secret (error 10220) unless it is forced. Every version has its own copy of the key.
      call(`${account}/workers/scripts/${name}/deployments?force=true`, {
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

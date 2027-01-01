/**
 * While a map or a new quality compiles in the background, three leaves out every object whose
 * pipeline is not ready. The veil of a body (TASK-094) may never be the one that is missing, so what
 * says `userData.mustNotWait` is compiled at once, before anything is drawn with it.
 */
interface DrawnObject {
  readonly material: { readonly userData: { readonly mustNotWait?: boolean } };
}

/** The part of three's `WebGPUBackend` this needs. `promises` is only there in the background. */
export interface CompilingBackend {
  createRenderPipeline(object: DrawnObject, promises: Promise<unknown>[] | null): void;
}

export function compileCoversAtOnce(backend: CompilingBackend): void {
  const create = backend.createRenderPipeline.bind(backend);
  backend.createRenderPipeline = (object, promises) =>
    create(object, object.material.userData.mustNotWait ? null : promises);
}

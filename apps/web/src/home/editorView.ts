/** Where the camera of the home editor looks (TASK-076). Mutable: dragging the floor moves it. */
export const editorView = { x: 0, z: 0 };

/**
 * The middle of the flat, a little towards the camera: the catalog covers the bottom. Seen from below
 * the flat is the other way up, and so is that little.
 */
export function resetEditorView(lookUp = false): void {
  editorView.x = lookUp ? -2 : 1.4;
  editorView.z = lookUp ? -2 : 1.4;
}

/** Where the camera of the home editor looks (TASK-076). Mutable: dragging the floor moves it. */
export const editorView = { x: 0, z: 0 };

/** The middle of the flat, a little towards the camera: the catalog covers the bottom. */
export function resetEditorView(): void {
  editorView.x = 1.4;
  editorView.z = 1.4;
}

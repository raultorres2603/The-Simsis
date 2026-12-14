// Vite/Vitest `?raw` imports return the file text. Used by the migration drift test.
declare module '*?raw' {
  const content: string;
  export default content;
}

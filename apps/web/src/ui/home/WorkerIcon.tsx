/** A head and shoulders with a spanner, drawn like the other icons of the HUD (TASK-082). */
export function WorkerIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8.5" cy="7.5" r="4" />
      <path d="M1.5 21v-1.5a5.5 5.5 0 0 1 5.5-5.5h2.5" />
      <path d="M21.9 11.2a3.4 3.4 0 0 0-4.6 4.1l-3.9 3.9a1.5 1.5 0 0 0 2.1 2.1l3.9-3.9a3.4 3.4 0 0 0 4.1-4.6l-2 2-1.6-.4-.4-1.6z" />
    </svg>
  );
}

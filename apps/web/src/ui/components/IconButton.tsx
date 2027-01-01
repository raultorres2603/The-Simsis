import type { ReactNode } from 'react';

export interface IconButtonProps {
  label: string;
  children: ReactNode;
  pressed?: boolean;
  /** For a button that opens something beside it: whether it is open. */
  expanded?: boolean;
  disabled?: boolean;
  /** Cannot be used now, but it stays reachable and says why when it is pressed. */
  unavailable?: boolean;
  onClick: () => void;
  className?: string;
  id?: string;
}

export function IconButton({
  label,
  children,
  pressed,
  expanded,
  disabled,
  unavailable,
  onClick,
  className,
  id,
}: IconButtonProps) {
  return (
    <button
      type="button"
      id={id}
      className={className ? `icon-button ${className}` : 'icon-button'}
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-disabled={unavailable ? 'true' : undefined}
      data-tip={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

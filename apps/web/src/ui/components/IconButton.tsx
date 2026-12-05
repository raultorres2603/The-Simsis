import type { ReactNode } from 'react';

export interface IconButtonProps {
  label: string;
  children: ReactNode;
  pressed?: boolean;
  onClick: () => void;
  className?: string;
}

export function IconButton({ label, children, pressed, onClick, className }: IconButtonProps) {
  return (
    <button
      type="button"
      className={className ? `icon-button ${className}` : 'icon-button'}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

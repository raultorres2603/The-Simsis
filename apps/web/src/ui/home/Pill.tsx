import type { ReactNode } from 'react';

/** One thing that goes on at home, with what can be done about it. */
export function Pill({
  label,
  icon,
  text,
  children,
}: {
  label: string;
  icon: ReactNode;
  text: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="home-status__pill" aria-label={label}>
      <span className="home-status__icon" aria-hidden="true">
        {icon}
      </span>
      <div className="home-status__text">{text}</div>
      {children}
    </section>
  );
}

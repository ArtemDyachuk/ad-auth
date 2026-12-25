import type { ReactNode } from "react";
import styles from "./AuthForm.module.css";

export function SecurityIconAction({
  label,
  tooltip,
  disabled = false,
  danger = false,
  onClick,
  children,
}: {
  label: string;
  tooltip?: string;
  disabled?: boolean;
  danger?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  const button = (
    <button
      className={`${styles.iconAction}${danger ? ` ${styles.iconActionDanger}` : ""}`}
      type="button"
      disabled={disabled && !tooltip}
      aria-disabled={disabled || undefined}
      aria-label={label}
      onClick={disabled ? undefined : onClick}
    >
      {children}
    </button>
  );

  if (!tooltip) return button;

  return (
    <span className={styles.actionTooltip}>
      {button}
      <span className={styles.actionTooltipText} role="tooltip">{tooltip}</span>
    </span>
  );
}

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import styles from "./AuthForm.module.css";

export function SecuritySectionHeader({
  icon,
  title,
  badge,
  checked = false,
  on = false,
  beforeAction,
  action,
}: {
  icon: ReactNode;
  title: string;
  badge?: string;
  checked?: boolean;
  on?: boolean;
  beforeAction?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.cardHead}>
      <div className={styles.cardIcon} aria-hidden="true">
        {icon}
      </div>
      <div className={styles.cardTitleBlock}>
        <h2>{title}</h2>
      </div>
      {checked || badge || beforeAction || action ? (
        <div className={styles.cardHeadAction}>
          {beforeAction}
          {checked ? (
            <span className={styles.statusCheck} aria-label="On">
              <Check size={14} aria-hidden />
            </span>
          ) : badge ? (
            <span className={`${on ? styles.badgeOn : styles.badgeOff}${/^\d+$/.test(badge) ? ` ${styles.badgeCount}` : ""}`}>
              {badge}
            </span>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

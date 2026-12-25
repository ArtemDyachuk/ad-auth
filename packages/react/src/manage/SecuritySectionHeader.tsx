import type { ReactNode } from "react";
import styles from "./AuthForm.module.css";

export function SecuritySectionHeader({
  icon,
  title,
  description,
  beforeAction,
  action,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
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
        {description ? <p className={styles.cardDescription}>{description}</p> : null}
      </div>
      {beforeAction || action ? (
        <div className={styles.cardHeadAction}>
          {beforeAction}
          {action}
        </div>
      ) : null}
    </div>
  );
}

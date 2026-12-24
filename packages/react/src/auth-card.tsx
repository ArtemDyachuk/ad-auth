import type { ReactNode } from "react";
import "./styles.css";

export function AuthCard({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="adAuthPage">
      <section className="adAuthCard">
        <h1 className="adAuthTitle">{title}</h1>
        {children}
        {footer ? <div className="adAuthFooter">{footer}</div> : null}
      </section>
    </div>
  );
}

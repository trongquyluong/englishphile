import type { ReactNode } from "react";

type PageIntroProps = {
  title: ReactNode;
  description?: ReactNode;
  before?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  id?: string;
};

export function PageIntro({ title, description, before, actions, children, id }: PageIntroProps) {
  return (
    <header className="page-intro">
      {before}
      <div className="page-intro-line">
        <div className="min-w-0">
          <h1 id={id} className="page-title">{title}</h1>
          {description ? <p className="page-description">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}

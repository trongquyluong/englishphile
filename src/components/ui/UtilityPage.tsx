import type { ReactNode } from "react";

export function UtilityPage({ icon, title, children, actions }: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <section className="mx-auto my-8 w-full max-w-2xl border-y border-line bg-paper px-5 py-8 sm:my-12 sm:px-9 sm:py-11">
      <div aria-hidden="true" className="mb-4 text-accent">{icon}</div>
      <h1 className="page-title">{title}</h1>
      <div className="page-description">{children}</div>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">{actions}</div>
    </section>
  );
}

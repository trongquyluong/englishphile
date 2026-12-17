"use client";

import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function currentAnchor() {
  return window.location.hash;
}

export function ContentsLinks({ items }: { items: { id: string; heading: string }[] }) {
  const anchor = useSyncExternalStore(subscribe, currentAnchor, () => "");

  return (
    <ol className="reading-contents mt-3 grid gap-1 text-sm leading-5 text-ink-soft">
      {items.map(({ id, heading }) => {
        const href = "#" + id;
        return <li key={id}>
          <a href={href} aria-current={anchor === href ? "location" : undefined} className="flex min-h-11 items-center rounded px-2 py-2 underline-offset-4 hover:text-accent-strong hover:underline">
            {heading}
          </a>
        </li>;
      })}
    </ol>
  );
}

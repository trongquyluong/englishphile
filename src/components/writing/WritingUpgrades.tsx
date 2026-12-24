"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { UpgradeVocabulary, WritingUpgrades } from "@/lib/writing/match-upgrade-vocab";

function SaveSrs({ item, saved, onSaved }: { item: UpgradeVocabulary; saved: boolean; onSaved: () => void }) {
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  async function enqueue() {
    if (pending.current || saved) return;
    pending.current = true;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/vocab/srs/enqueue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vocabItemId: item.id }),
      });
      if (response.status === 401) setNeedsLogin(true);
      else if (response.ok) onSaved();
      else {
        const body = await response.json().catch(() => null) as { error?: string } | null;
        setMessage(body?.error ?? "Chưa lưu được cụm từ. Hãy thử lại.");
      }
    } catch {
      setMessage("Hãy kiểm tra kết nối rồi thử lưu lại.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
    <div className="min-w-0 flex-1 basis-28 text-sm wrap-anywhere">
      <strong lang="en">{item.term}</strong>
      {item.ipa ? <span className="ml-2 text-ink-soft">{item.ipa}</span> : null}
      {item.meaningVi ? <p className="text-ink-soft">{item.meaningVi}</p> : null}
    </div>
    <button type="button" className="btn btn-secondary whitespace-nowrap" disabled={saving || saved || needsLogin}
      onClick={() => void enqueue()} aria-label={`${saved ? "Đã lưu SRS" : "Lưu SRS"}: ${item.term}`}>
      {saved ? "Đã lưu SRS" : saving ? "Đang lưu…" : "+ Lưu SRS"}
    </button>
    <span role="status" className={message || needsLogin ? "w-full text-sm text-ink-soft" : "sr-only"}>
      {needsLogin ? <Link href={`/auth/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`} className="underline">Đăng nhập để lưu cụm từ</Link>
        : message || (saved ? "Đã lưu SRS" : "")}
    </span>
  </div>;
}

function CopySuggestion({ text }: { text: string }) {
  const [status, setStatus] = useState("");
  return <div className="flex flex-wrap items-center gap-x-2">
    <button type="button" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-strong underline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setStatus("Đã sao chép");
        } catch {
          setStatus("Hãy bôi đen câu và sao chép thủ công.");
        }
      }}>Sao chép</button>
    <span role="status" className="text-sm text-ink-soft">{status}</span>
  </div>;
}

export function WritingUpgradesView({ upgrades }: { upgrades?: WritingUpgrades }) {
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  if (!upgrades?.suggestions.length) return null;

  return <section aria-label="Gợi ý nâng cấp cách diễn đạt" className="grid min-w-0 gap-2 border-t border-line pt-4">
    <h3 className="font-semibold">Gợi ý nâng cấp cách diễn đạt</h3>
    <ul className="divide-y divide-line">
      {upgrades.suggestions.map(({ text, items }) => <li key={text} className="grid min-w-0 gap-1 py-2">
        {items.length !== 1 || items[0].term.toLowerCase() !== text.toLowerCase()
          ? <p lang="en" className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{text}</p>
          : null}
        {text.trim().split(/\s+/).length >= 8 ? <CopySuggestion text={text} /> : null}
        {items.map(item => <SaveSrs key={item.id} item={item} saved={saved.has(item.id) || upgrades.savedIds.includes(item.id)}
          onSaved={() => setSaved(current => new Set(current).add(item.id))} />)}
      </li>)}
    </ul>
  </section>;
}

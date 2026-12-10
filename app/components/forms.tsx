"use client";

import { useEffect, useState } from "react";

function useEnabled(path: string) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    fetch(path)
      .then((r) => r.json())
      .then((j) => setEnabled(Boolean(j.enabled)))
      .catch(() => setEnabled(false));
  }, [path]);
  return enabled;
}

// Off-screen field that people never see; bots fill it.
function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
      <label>
        Website
        <input tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} name="website" />
      </label>
    </div>
  );
}

export function FeedbackForm() {
  const enabled = useEnabled("/api/feedback");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "ok" | "err"; text?: string }>({ kind: "idle" });

  if (enabled === false) return <div className="notice">Feedback opens soon.</div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ kind: "busy" });
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rating, message, email, website, page: window.location.pathname }),
      });
      const j = await res.json();
      if (res.ok) {
        setStatus({ kind: "ok", text: "Thanks. Your feedback was sent." });
        setMessage("");
        setRating(0);
      } else setStatus({ kind: "err", text: j.error ?? "Something went wrong." });
    } catch {
      setStatus({ kind: "err", text: "Network error." });
    }
  };

  return (
    <form className="form-grid" onSubmit={submit} style={{ position: "relative" }} aria-label="Feedback">
      <div className="field">
        <span>How useful was the replay?</span>
        <div className="seg" role="radiogroup" aria-label="Rating from 1 to 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-pressed={rating === n} onClick={() => setRating(n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        Message
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} required placeholder="What would make this more useful?" />
      </label>
      <label className="field">
        Email (optional, only if you want a reply)
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      <Honeypot value={website} onChange={setWebsite} />
      <button className="btn primary" type="submit" disabled={status.kind === "busy" || !rating || enabled === null}>
        {status.kind === "busy" ? "Sending…" : "Send feedback"}
      </button>
      {status.text ? <div className={`notice ${status.kind === "err" ? "error" : ""}`}>{status.text}</div> : null}
    </form>
  );
}

export function SubscribeForm() {
  const enabled = useEnabled("/api/subscribe");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "busy" | "ok" | "err"; text?: string }>({ kind: "idle" });

  if (enabled === false) return <div className="notice">Email updates open soon.</div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus({ kind: "busy" });
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, consent, website }),
      });
      const j = await res.json();
      if (res.ok) setStatus({ kind: "ok", text: "You're on the list." });
      else setStatus({ kind: "err", text: j.error ?? "Something went wrong." });
    } catch {
      setStatus({ kind: "err", text: "Network error." });
    }
  };

  return (
    <form className="form-grid" onSubmit={submit} style={{ position: "relative" }} aria-label="Email updates">
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <label className="field" style={{ flex: "1 1 220px" }}>
          <span className="sr-only">Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email" />
        </label>
        <button className="btn primary" type="submit" disabled={status.kind === "busy" || enabled === null}>
          {status.kind === "busy" ? "Adding…" : "Get updates"}
        </button>
      </div>
      <label className="hint" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
        I agree to receive occasional product emails about Stop Rehearsal. Unsubscribe any time. We never share your email.
      </label>
      <Honeypot value={website} onChange={setWebsite} />
      {status.text ? <div className={`notice ${status.kind === "err" ? "error" : ""}`}>{status.text}</div> : null}
    </form>
  );
}

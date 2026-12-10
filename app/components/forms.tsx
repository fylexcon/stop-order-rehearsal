"use client";

import { useEffect, useState } from "react";
import { formResponse } from "@/lib/form-response.mjs";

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

type FormStatus = { kind: "idle" | "busy" | "ok" | "err" | "closed"; text?: string };

function useSubmission(path: string, success: string, opensSoon: string) {
  const enabled = useEnabled(path);
  const [status, setStatus] = useState<FormStatus>({ kind: "idle" });
  const [retryAt, setRetryAt] = useState(0);
  const busy = status.kind === "busy";
  const closed = enabled === false || status.kind === "closed";
  const blocked = enabled !== true || closed || busy || retryAt > Date.now();

  useEffect(() => {
    if (!retryAt) return;
    let timeout: ReturnType<typeof setTimeout>;
    const release = () => {
      const remaining = retryAt - Date.now();
      if (remaining > 0) timeout = setTimeout(release, Math.min(remaining, 2_147_483_647));
      else {
        setRetryAt(0);
        setStatus({ kind: "idle" });
      }
    };
    release();
    return () => clearTimeout(timeout);
  }, [retryAt]);

  async function submit(body: object) {
    if (blocked) return false;
    setStatus({ kind: "busy" });
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const outcome = await formResponse(response, { success, opensSoon });
      if (outcome.retryAt && outcome.retryAt > Date.now()) setRetryAt(outcome.retryAt);
      setStatus(outcome);
      return outcome.kind === "ok";
    } catch {
      setStatus({ kind: "err", text: "Network error." });
      return false;
    }
  }

  return { status, busy, blocked, closed, opensSoon, submit };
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
  const form = useSubmission("/api/feedback", "Thanks. Your feedback was sent.", "Feedback opens soon.");
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  if (form.closed) return <div className="notice" role="status">{form.opensSoon}</div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await form.submit({ rating, message, email, website, page: window.location.pathname })) {
      setMessage("");
      setRating(0);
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
      <button className="btn primary" type="submit" disabled={form.blocked || !rating}>
        {form.busy ? "Sending…" : "Send feedback"}
      </button>
      {form.status.text ? <div className={`notice ${form.status.kind === "err" ? "error" : ""}`} role="status">{form.status.text}</div> : null}
    </form>
  );
}

export function SubscribeForm() {
  const form = useSubmission("/api/subscribe", "Your request is pending.", "Email updates open soon.");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState("");
  if (form.closed) return <div className="notice" role="status">{form.opensSoon}</div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    await form.submit({ email, consent, website });
  };

  return (
    <form className="form-grid" onSubmit={submit} style={{ position: "relative" }} aria-label="Email updates">
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <label className="field" style={{ flex: "1 1 220px" }}>
          <span className="sr-only">Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email" />
        </label>
        <button className="btn primary" type="submit" disabled={form.blocked}>
          {form.busy ? "Adding…" : "Request updates"}
        </button>
      </div>
      <label className="hint" style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
        I want to hear about Stop Rehearsal updates.
      </label>
      <p className="hint">We&apos;ll ask you to confirm before we ever email you. Emails are processed by Resend.</p>
      <Honeypot value={website} onChange={setWebsite} />
      {form.status.text ? <div className={`notice ${form.status.kind === "err" ? "error" : ""}`} role="status">{form.status.text}</div> : null}
    </form>
  );
}

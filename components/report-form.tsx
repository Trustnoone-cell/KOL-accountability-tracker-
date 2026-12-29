"use client";

import { useEffect, useState } from "react";

export function ReportForm() {
  const [challenge, setChallenge] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/reports/challenge", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { challenge?: string; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not start the form.");
        if (!cancelled) setChallenge(data.challenge ?? "");
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not start the form.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setStatus("submitting");
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set("challenge", challenge);
    try {
      const response = await fetch("/api/reports", { method: "POST", body });
      const data = (await response.json()) as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error ?? "The report could not be saved.");
      setStatus("done");
      setMessage(data.message ?? "Report received.");
      form.reset();
    } catch (err) {
      setStatus("idle");
      setError(err instanceof Error ? err.message : "The report could not be saved.");
    }
  }

  if (status === "done") {
    return (
      <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-emerald-100">
        <p>{message}</p>
        <p className="mt-2 text-sm text-emerald-200/80">
          Keep your own copies of transaction links and screenshots. This form does not send anything to the FBI or
          anyone else.
        </p>
      </div>
    );
  }

  return (
    <form className="space-y-5 rounded-2xl border border-slate-800 bg-[#0d121b] p-4 md:p-6" onSubmit={onSubmit}>
      <p className="text-sm text-slate-300">
        Use this form to privately report a Solana wallet you believe scammed people. Reports are stored for the site
        owner to review. They are not shown on the public tracker.
      </p>
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
        Never paste a private key, seed phrase, or recovery words. This site will reject reports that look like wallet
        secrets.
      </div>

      <label className="block space-y-2">
        <span className="text-sm text-slate-300">Suspected wallet address</span>
        <input
          name="wallet"
          required
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 font-mono text-sm text-slate-100 outline-none ring-sky-400 focus:ring-2"
          placeholder="Solana wallet address"
        />
      </label>

      <label className="block space-y-2">
        <span className="text-sm text-slate-300">Coin contract address</span>
        <input
          name="mint"
          required
          autoComplete="off"
          spellCheck={false}
          className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 font-mono text-sm text-slate-100 outline-none ring-sky-400 focus:ring-2"
          placeholder="Solana token mint"
        />
      </label>

      <label className="block space-y-2">
        <span className="text-sm text-slate-300">Transaction links or signatures</span>
        <textarea
          name="transactions"
          required
          rows={4}
          className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 font-mono text-sm text-slate-100 outline-none ring-sky-400 focus:ring-2"
          placeholder="One Solscan, Solana Explorer, or signature per line"
        />
        <span className="block text-xs text-slate-500">
          Paste your own successful transaction for this coin. On pump.fun and most exchanges, a purchase goes through a
          pool, so the wallet you are reporting often does not appear in that transaction. Missing, failed, or unrelated
          transactions are rejected. The owner will see whether the reported wallet was directly involved.
        </span>
      </label>

      <label className="block space-y-2">
        <span className="text-sm text-slate-300">What were you promised?</span>
        <textarea
          name="promised"
          required
          minLength={20}
          maxLength={4000}
          rows={5}
          className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 text-sm text-slate-100 outline-none ring-sky-400 focus:ring-2"
          placeholder="Describe the promise, the loss, and any public posts or chats that matter."
        />
      </label>

      <label className="block space-y-2">
        <span className="text-sm text-slate-300">Screenshots (optional, up to 3)</span>
        <input
          name="screenshots"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="block w-full text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-slate-100"
        />
        <span className="block text-xs text-slate-500">JPEG, PNG, or WebP. 1.5 MB each.</span>
      </label>

      <label className="flex items-start gap-3 text-sm text-slate-300">
        <input
          name="share_with_authorities"
          type="checkbox"
          value="yes"
          required
          className="mt-1 h-4 w-4 rounded border-slate-600 bg-[#07090d]"
        />
        <span>
          I agree that this report and its evidence may be shared with authorities. I understand the site owner reviews
          reports privately and decides whether to submit anything by hand.
        </span>
      </label>

      <div className="hidden" aria-hidden="true">
        <label>
          Company website
          <input name="company_website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {error ? (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={status === "submitting" || !challenge}
        className="w-full rounded-xl bg-sky-400 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status === "submitting" ? "Checking transactions…" : "Submit private report"}
      </button>
    </form>
  );
}

"use client";

import { useEffect, useState } from "react";

type WalletSummary = {
  wallet: string;
  reportCount: number;
  uniqueReporters: number;
  flaggedForReview: boolean;
  latestAt: string;
  mints: string[];
  walletDirectlyInvolvedCount: number;
};

type ReportDetail = {
  id: string;
  createdAt: string;
  mint: string;
  promised: string;
  transactions: Array<{
    signature: string;
    blockTime: number | null;
    walletInvolved?: boolean;
    signers?: string[];
  }>;
  attachments: Array<{ id: string; filename: string; contentType: string }>;
};

export function AdminReview() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [wallets, setWallets] = useState<WalletSummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportDetail[]>([]);
  const [loading, setLoading] = useState(false);

  async function loadWallets() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/wallets", { cache: "no-store" });
      const data = (await response.json()) as { wallets?: WalletSummary[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not load reports.");
      setWallets(data.wallets ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reports.");
    } finally {
      setLoading(false);
    }
  }

  async function openWallet(wallet: string) {
    setSelected(wallet);
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/wallets/${wallet}`, { cache: "no-store" });
      const data = (await response.json()) as { reports?: ReportDetail[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not load that wallet.");
      setReports(data.reports ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load that wallet.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/session", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { configured: boolean; authenticated: boolean };
        if (cancelled) return;
        setConfigured(data.configured);
        setAuthenticated(data.authenticated);
        if (!data.authenticated) return;
        setLoading(true);
        const walletsResponse = await fetch("/api/admin/wallets", { cache: "no-store" });
        const walletsData = (await walletsResponse.json()) as { wallets?: WalletSummary[]; error?: string };
        if (cancelled) return;
        if (!walletsResponse.ok) throw new Error(walletsData.error ?? "Could not load reports.");
        setWallets(walletsData.wallets ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Could not check admin access.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Sign-in failed.");
      return;
    }
    setPassword("");
    setAuthenticated(true);
    await loadWallets();
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setWallets([]);
    setSelected(null);
    setReports([]);
  }

  if (configured === false) {
    return (
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-amber-100">
        Admin review is locked until <code>REPORT_ADMIN_PASSWORD</code> and <code>REPORT_ADMIN_SESSION_SECRET</code> are
        set. There is no default password.
      </div>
    );
  }

  if (!authenticated) {
    return (
      <form className="space-y-4 rounded-2xl border border-slate-800 bg-[#0d121b] p-5" onSubmit={login}>
        <p className="text-sm text-slate-300">Private owner review. Reports are not available without signing in.</p>
        <label className="block space-y-2">
          <span className="text-sm text-slate-300">Admin password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            className="w-full rounded-xl border border-slate-700 bg-[#07090d] px-4 py-3 text-slate-100 outline-none ring-sky-400 focus:ring-2"
          />
        </label>
        {error ? (
          <p className="text-sm text-amber-200" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" className="w-full rounded-xl bg-sky-400 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-300">
          Sign in
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">
          Five distinct reporter groups flag a wallet for review. A group is not proof of five different people: reports
          are counted together when they share a hashed network connection or a hashed transaction signer. Repeat reports
          stay available for review. You can still open and export a wallet before the threshold. Nothing is sent to IC3
          automatically.
        </p>
        <button
          type="button"
          onClick={logout}
          className="rounded-full border border-slate-700 px-4 py-1.5 text-sm text-slate-300"
        >
          Sign out
        </button>
      </div>
      {error ? (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p className="text-sm text-slate-400">Loading private reports…</p> : null}

      <div className="space-y-3">
        {wallets.length === 0 && !loading ? (
          <p className="rounded-2xl border border-slate-800 bg-[#0d121b] p-5 text-sm text-slate-400">No reports yet.</p>
        ) : null}
        {wallets.map((wallet) => (
          <button
            key={wallet.wallet}
            type="button"
            onClick={() => openWallet(wallet.wallet)}
            className={`block w-full rounded-2xl border p-4 text-left ${
              selected === wallet.wallet ? "border-sky-400 bg-sky-400/10" : "border-slate-800 bg-[#0d121b]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="break-all font-mono text-sm text-white">{wallet.wallet}</span>
              {wallet.flaggedForReview ? (
                <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-slate-950">
                  Review threshold reached
                </span>
              ) : (
                <span className="rounded-full border border-slate-700 px-2 py-0.5 text-xs text-slate-400">
                  Below review threshold
                </span>
              )}
            </div>
            <p className="mt-2 text-sm text-slate-400">
              {wallet.uniqueReporters} reporter group{wallet.uniqueReporters === 1 ? "" : "s"} · {wallet.reportCount}{" "}
              report{wallet.reportCount === 1 ? "" : "s"} · reported wallet directly involved in{" "}
              {wallet.walletDirectlyInvolvedCount} report{wallet.walletDirectlyInvolvedCount === 1 ? "" : "s"}
            </p>
          </button>
        ))}
      </div>

      {selected ? (
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-[#10151f] p-4 md:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="break-all font-mono text-sm text-white">{selected}</h2>
            <a
              href={`/api/admin/export/${selected}`}
              className="inline-flex justify-center rounded-xl bg-sky-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-300"
            >
              Export evidence ZIP
            </a>
          </div>
          <p className="text-xs text-slate-500">
            Download the ZIP and submit it yourself at{" "}
            <a href="https://www.ic3.gov/" target="_blank" rel="noreferrer">
              ic3.gov
            </a>{" "}
            if you decide the evidence warrants it.
          </p>
          {reports.map((report) => (
            <article key={report.id} className="space-y-3 rounded-xl border border-slate-800 bg-[#0d121b] p-4">
              <p className="text-xs text-slate-500">{report.createdAt}</p>
              <p className="break-all font-mono text-xs text-slate-400">Mint {report.mint}</p>
              <p className="text-sm text-slate-200">{report.promised}</p>
              <ul className="space-y-2 text-xs">
                {report.transactions.map((tx) => (
                  <li key={tx.signature} className="break-all">
                    <a href={`https://solscan.io/tx/${tx.signature}`} target="_blank" rel="noreferrer">
                      {tx.signature}
                    </a>
                    <p className="mt-1 text-slate-500">
                      {tx.walletInvolved
                        ? "Reported wallet was directly involved in this transaction."
                        : "Reported wallet was not directly involved. This can still be a valid coin purchase through a pool."}
                    </p>
                    {tx.signers?.length ? (
                      <p className="mt-1 break-all text-slate-500">Signer{tx.signers.length === 1 ? "" : "s"}: {tx.signers.join(", ")}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
              {report.attachments.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {report.attachments.map((attachment) => (
                    <a key={attachment.id} href={`/api/admin/attachments/${attachment.id}`} target="_blank" rel="noreferrer">
                      {/* Private screenshots are served only through the authenticated admin route. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/admin/attachments/${attachment.id}`}
                        alt={attachment.filename}
                        className="max-h-64 w-full rounded-lg border border-slate-800 object-contain"
                      />
                    </a>
                  ))}
                </div>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}

"use client";

import { useState, useSyncExternalStore } from "react";
import {
  canCopyPng,
  canvasToPngBlob,
  downloadBlob,
  drawCompareReceipt,
  drawSingleReceipt,
  drawTimingReceipt,
  drawTokenReceipt,
} from "@/lib/receipt-card";
import type { TimingLookupResult } from "@/lib/timing";
import type { CaLookupResult, LookupResult } from "@/lib/types";

type ShareActionsProps =
  | { mode: "single"; result: LookupResult; shareUrl: string }
  | { mode: "compare"; left: LookupResult; right: LookupResult; shareUrl: string }
  | { mode: "token"; result: CaLookupResult; shareUrl: string }
  | { mode: "timing"; result: TimingLookupResult; shareUrl: string };

function buttonClass(active = false) {
  return `rounded-full border px-4 py-1.5 text-sm ${
    active ? "border-emerald-400 bg-emerald-400/10 text-emerald-200" : "border-slate-700 text-slate-200 hover:border-sky-400"
  }`;
}

export function ShareActions(props: ShareActionsProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const copyCardSupported = useSyncExternalStore(
    () => () => undefined,
    () => canCopyPng(),
    () => false,
  );

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(props.shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      setError("Could not copy the share link.");
    }
  }

  async function renderCard(): Promise<HTMLCanvasElement> {
    const canvas = document.createElement("canvas");
    if (props.mode === "single") drawSingleReceipt(canvas, props.result);
    else if (props.mode === "token") drawTokenReceipt(canvas, props.result);
    else if (props.mode === "timing") drawTimingReceipt(canvas, props.result);
    else drawCompareReceipt(canvas, props.left, props.right);
    return canvas;
  }

  function filename() {
    if (props.mode === "single") {
      const handle = props.result.profile.username ?? "trader";
      return `kol-receipt-${handle}.png`;
    }
    if (props.mode === "token") {
      const symbol = props.result.token.symbol ?? "token";
      return `token-receipt-${symbol}.png`;
    }
    if (props.mode === "timing") {
      const handle = props.result.username ?? "wallet";
      const symbol = props.result.tokenSymbol ?? "token";
      return `call-timing-${handle}-${symbol}.png`;
    }
    const left = props.left.profile.username ?? "left";
    const right = props.right.profile.username ?? "right";
    return `kol-receipt-${left}-vs-${right}.png`;
  }

  async function downloadCard() {
    setBusy(true);
    setError(null);
    try {
      const canvas = await renderCard();
      const blob = await canvasToPngBlob(canvas);
      downloadBlob(blob, filename());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download the receipt card.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCard() {
    setBusy(true);
    setError(null);
    try {
      const canvas = await renderCard();
      const blob = await canvasToPngBlob(canvas);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not copy the receipt card.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass(copiedLink)} onClick={() => void copyShareLink()}>
          {copiedLink ? "Copied share link" : "Copy Share Link"}
        </button>
        <button type="button" className={buttonClass()} onClick={() => void downloadCard()} disabled={busy}>
          Download Receipt Card
        </button>
        {copyCardSupported ? (
          <button type="button" className={buttonClass(copiedCard)} onClick={() => void copyCard()} disabled={busy}>
            {copiedCard ? "Copied card" : "Copy Card"}
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-amber-200">{error}</p> : null}
    </div>
  );
}

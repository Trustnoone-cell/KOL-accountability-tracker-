import { randomId } from "./crypto.ts";
import { reportingConfigured } from "./env.ts";
import {
  checkSubmitRateLimit,
  fingerprintSecret,
  ipFingerprint,
  readReporterId,
  recordSubmitRateLimit,
  reporterCookieHeader,
  reporterFingerprint,
  signerFingerprint,
  verifyChallenge,
} from "./spam.ts";
import { getReportStore, type ReportStore } from "./store.ts";
import { verifyTransactions } from "./tx-verify.ts";
import type { StoredAttachment, StoredReport } from "./types.ts";
import {
  MAX_PROMISED_CHARS,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOTS,
  MAX_TRANSACTIONS,
  MIN_PROMISED_CHARS,
  clientIp,
  detectImageKind,
  looksLikeSecretMaterial,
  normalizeAddress,
  parseTransactionInputs,
  requestOriginAllowed,
} from "./validate.ts";

export type SubmitResult =
  | { ok: true; setCookie?: string }
  | { ok: false; status: number; error: string; setCookie?: string };

function jsonError(status: number, error: string, setCookie?: string): SubmitResult {
  return { ok: false, status, error, setCookie };
}

async function readScreenshot(file: File): Promise<{ bytes: Uint8Array; contentType: StoredAttachment["contentType"] } | { error: string }> {
  if (file.size <= 0) return { error: "Empty screenshot files are not accepted." };
  if (file.size > MAX_SCREENSHOT_BYTES) {
    return { error: "Each screenshot must be 1.5 MB or smaller." };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = detectImageKind(bytes);
  if (!contentType) return { error: "Screenshots must be JPEG, PNG, or WebP images." };
  return { bytes, contentType };
}

export async function submitWalletReport(request: Request, store: ReportStore = getReportStore()): Promise<SubmitResult> {
  if (!reportingConfigured() || !fingerprintSecret()) {
    return jsonError(503, "Wallet reporting is not configured yet.");
  }
  if (!requestOriginAllowed(request)) {
    return jsonError(403, "Submit the form from this site.");
  }

  const reporter = reporterCookieHeader(request, readReporterId(request));
  const ip = clientIp(request);
  const ipHash = ipFingerprint(ip);
  const fingerprint = reporterFingerprint(ip, reporter.id);
  if (!ipHash || !fingerprint) {
    return jsonError(503, "Wallet reporting is not configured yet.", reporter.header);
  }

  const rateError = await checkSubmitRateLimit(store, ipHash);
  if (rateError) return jsonError(429, rateError, reporter.header);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "Submit the report as a form.", reporter.header);
  }

  const honeypot = String(form.get("company_website") ?? "").trim();
  if (honeypot) {
    return { ok: true, setCookie: reporter.header };
  }

  const challenge = String(form.get("challenge") ?? "");
  if (!verifyChallenge(challenge)) {
    return jsonError(400, "Refresh the form and try again.", reporter.header);
  }

  const wallet = normalizeAddress(String(form.get("wallet") ?? ""));
  const mint = normalizeAddress(String(form.get("mint") ?? ""));
  const promised = String(form.get("promised") ?? "").trim();
  const transactionsRaw = String(form.get("transactions") ?? "");
  const consent = String(form.get("share_with_authorities") ?? "");

  if (!wallet) return jsonError(400, "Enter a valid Solana wallet address.", reporter.header);
  if (!mint) return jsonError(400, "Enter a valid Solana coin contract address.", reporter.header);
  if (wallet === mint) return jsonError(400, "Wallet and coin contract must be different addresses.", reporter.header);
  if (promised.length < MIN_PROMISED_CHARS || promised.length > MAX_PROMISED_CHARS) {
    return jsonError(400, "Describe what you were promised in 20 to 4000 characters.", reporter.header);
  }
  if (looksLikeSecretMaterial(promised) || looksLikeSecretMaterial(transactionsRaw) || looksLikeSecretMaterial(wallet)) {
    return jsonError(400, "Do not submit private keys, seed phrases, or recovery words.", reporter.header);
  }
  if (consent !== "yes") {
    return jsonError(400, "Confirm that this report may be shared with authorities.", reporter.header);
  }

  const parsed = parseTransactionInputs(transactionsRaw);
  if (parsed.invalid.length) {
    return jsonError(400, "Each transaction must be a Solana signature or explorer link.", reporter.header);
  }
  if (parsed.signatures.length < 1) {
    return jsonError(400, "Add at least one Solana transaction link or signature.", reporter.header);
  }
  if (parsed.signatures.length > MAX_TRANSACTIONS) {
    return jsonError(400, `Add at most ${MAX_TRANSACTIONS} transactions.`, reporter.header);
  }

  const files = form.getAll("screenshots").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > MAX_SCREENSHOTS) {
    return jsonError(400, `Attach at most ${MAX_SCREENSHOTS} screenshots.`, reporter.header);
  }

  const preparedScreenshots: Array<{
    filename: string;
    bytes: Uint8Array;
    contentType: StoredAttachment["contentType"];
  }> = [];
  for (const file of files) {
    const screenshot = await readScreenshot(file);
    if ("error" in screenshot) return jsonError(400, screenshot.error, reporter.header);
    preparedScreenshots.push({
      filename: file.name.replace(/[^\w.\-]+/g, "_").slice(0, 80) || "screenshot",
      bytes: screenshot.bytes,
      contentType: screenshot.contentType,
    });
  }

  let verified;
  try {
    verified = await verifyTransactions(parsed.signatures, wallet, mint);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not verify the transactions.";
    return jsonError(400, message, reporter.header);
  }

  for (const tx of verified) {
    const claimed = await store.setJSON(`signatures/${tx.signature}`, { used: true }, { onlyIfNew: true });
    if (!claimed) {
      return jsonError(400, "One of those transactions was already included in a report.", reporter.header);
    }
  }

  const attachments: StoredAttachment[] = [];
  for (const screenshot of preparedScreenshots) {
    const id = randomId(16);
    await store.setBytes(`attachments/${id}`, screenshot.bytes);
    attachments.push({
      id,
      filename: screenshot.filename,
      contentType: screenshot.contentType,
      size: screenshot.bytes.length,
    });
  }

  const signerFingerprints = [
    ...new Set(
      verified
        .flatMap((tx) => tx.signers)
        .map((signer) => signerFingerprint(signer))
        .filter((value): value is string => Boolean(value)),
    ),
  ];

  const report: StoredReport = {
    id: randomId(16),
    createdAt: new Date().toISOString(),
    wallet,
    mint,
    promised,
    transactions: verified,
    attachments,
    reporterFingerprint: fingerprint,
    connectionFingerprint: ipHash,
    signerFingerprints,
    shareWithAuthorities: true,
  };

  await store.setJSON(`reports/${report.id}.json`, report);
  await store.setJSON(`wallet-index/${wallet}/${report.id}`, { id: report.id });
  await recordSubmitRateLimit(store, ipHash);

  return { ok: true, setCookie: reporter.header };
}

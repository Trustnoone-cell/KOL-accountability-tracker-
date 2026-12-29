import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adminConfigured, reportingConfigured } from "./reports/env.ts";
import { requireAdmin, verifyAdminPassword } from "./reports/auth.ts";
import { countReporterGroups, summarizeWallets } from "./reports/review.ts";
import { inspectTransaction } from "./reports/tx-verify.ts";
import {
  detectImageKind,
  extractTransactionSignature,
  looksLikeSecretMaterial,
  parseTransactionInputs,
} from "./reports/validate.ts";
import { buildZip } from "./reports/zip.ts";
import type { StoredReport } from "./reports/types.ts";

describe("wallet report validation", () => {
  it("extracts signatures from explorer links", () => {
    const signature = "4v7iwrUtYoqM1W54oryBfbjFRAJvtfWZfDpcEtHoZCmJAccBAZq83xvUNJQ8BoHQQ3CGMzPtzjQXEYMJHYa7fywv";
    assert.equal(extractTransactionSignature(`https://solscan.io/tx/${signature}`), signature);
    assert.equal(extractTransactionSignature(`https://explorer.solana.com/tx/${signature}`), signature);
    assert.equal(parseTransactionInputs(`${signature}\nhttps://solscan.io/tx/${signature}`).signatures.length, 1);
  });

  it("rejects seed phrases and recovery wording", () => {
    assert.equal(looksLikeSecretMaterial("abandon ability able about above absent absorb abstract academy access accident account"), true);
    assert.equal(looksLikeSecretMaterial("Please find my seed phrase below"), true);
    assert.equal(looksLikeSecretMaterial("They promised a 10x listing and then rugged the chart."), false);
    assert.equal(
      looksLikeSecretMaterial("1111111111111111111111111111111111111111111111111111111111111111"),
      false,
    );
    assert.equal(
      looksLikeSecretMaterial(Array.from({ length: 64 }, (_, i) => String(i % 256)).join(",")),
      true,
    );
  });

  it("detects jpeg png and webp magic bytes", () => {
    assert.equal(detectImageKind(Uint8Array.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
    assert.equal(detectImageKind(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "image/png");
    assert.equal(
      detectImageKind(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
      "image/webp",
    );
    assert.equal(detectImageKind(Uint8Array.from([0x00, 0x01, 0x02])), null);
  });
});

describe("transaction inspection", () => {
  const wallet = "B6kc6jobReDbvVn8w58J7Vr1biFmDWp6wHvPe2N5fz2Q";
  const mint = "Hu7o93UsaRNPFR6VYwBTZKbthdd9Yw3GgcWwZbCtpump";
  const signature = "4v7iwrUtYoqM1W54oryBfbjFRAJvtfWZfDpcEtHoZCmJAccBAZq83xvUNJQ8BoHQQ3CGMzPtzjQXEYMJHYa7fywv";

  it("accepts a successful transaction that includes the wallet and mint", () => {
    const verified = inspectTransaction(
      signature,
      {
        blockTime: 1798410829,
        meta: {
          err: null,
          postTokenBalances: [{ owner: wallet, mint }],
        },
        transaction: { message: { accountKeys: [{ pubkey: wallet, signer: true }, { pubkey: mint }] } },
      },
      wallet,
      mint,
    );
    assert.equal(verified.walletInvolved, true);
    assert.equal(verified.mintInvolved, true);
    assert.deepEqual(verified.signers, [wallet]);
  });

  it("accepts a victim purchase that involves the coin even when the reported wallet is absent", () => {
    const buyer = "HdfP3wXLqX38DAWYQ8wnobxS67vjDG1bKZn5AgUCf5c1";
    const verified = inspectTransaction(
      signature,
      {
        blockTime: 1798410829,
        meta: {
          err: null,
          postTokenBalances: [{ owner: buyer, mint }],
        },
        transaction: {
          message: { accountKeys: [{ pubkey: buyer, signer: true }, { pubkey: mint }] },
        },
      },
      wallet,
      mint,
    );
    assert.equal(verified.walletInvolved, false);
    assert.equal(verified.mintInvolved, true);
    assert.deepEqual(verified.signers, [buyer]);
  });

  it("rejects missing, failed, or unrelated transactions", () => {
    assert.throws(() => inspectTransaction(signature, null, wallet, mint), /not found/);
    assert.throws(
      () =>
        inspectTransaction(
          signature,
          { meta: { err: { InstructionError: [0, "Custom"] } }, transaction: { message: { accountKeys: [wallet, mint] } } },
          wallet,
          mint,
        ),
      /failed on-chain/,
    );
    assert.throws(
      () =>
        inspectTransaction(
          signature,
          { meta: { err: null }, transaction: { message: { accountKeys: [{ pubkey: wallet, signer: true }] } } },
          wallet,
          mint,
        ),
      /does not involve the reported coin/,
    );
  });
});

describe("wallet grouping", () => {
  function report(
    partial: Partial<StoredReport> & Pick<StoredReport, "id" | "wallet" | "reporterFingerprint">,
  ): StoredReport {
    return {
      createdAt: "2026-12-27T00:00:00.000Z",
      mint: "Hu7o93UsaRNPFR6VYwBTZKbthdd9Yw3GgcWwZbCtpump",
      promised: "They promised a guaranteed listing.",
      transactions: [],
      attachments: [],
      connectionFingerprint: partial.connectionFingerprint ?? partial.reporterFingerprint,
      signerFingerprints: partial.signerFingerprints ?? [],
      shareWithAuthorities: true,
      ...partial,
    };
  }

  it("flags a wallet only after five distinct reporter groups", () => {
    const wallet = "B6kc6jobReDbvVn8w58J7Vr1biFmDWp6wHvPe2N5fz2Q";
    const four = [1, 2, 3, 4].map((n) =>
      report({
        id: `r${n}`,
        wallet,
        reporterFingerprint: `fp${n}`,
        connectionFingerprint: `conn${n}`,
        signerFingerprints: [`signer${n}`],
        createdAt: `2026-12-27T00:0${n}:00.000Z`,
      }),
    );
    const fourSummary = summarizeWallets(four)[0];
    assert.equal(fourSummary.uniqueReporters, 4);
    assert.equal(fourSummary.flaggedForReview, false);

    const five = [
      ...four,
      report({
        id: "r5",
        wallet,
        reporterFingerprint: "fp5",
        connectionFingerprint: "conn5",
        signerFingerprints: ["signer5"],
        createdAt: "2026-12-27T00:05:00.000Z",
      }),
      report({
        id: "r5b",
        wallet,
        reporterFingerprint: "fp5-repeat",
        connectionFingerprint: "conn5",
        signerFingerprints: ["signer5b"],
        createdAt: "2026-12-27T00:06:00.000Z",
      }),
    ];
    const fiveSummary = summarizeWallets(five)[0];
    assert.equal(fiveSummary.reportCount, 6);
    assert.equal(fiveSummary.uniqueReporters, 5);
    assert.equal(fiveSummary.flaggedForReview, true);
  });

  it("does not treat cookie resets or copied signers as new reporter groups", () => {
    const wallet = "B6kc6jobReDbvVn8w58J7Vr1biFmDWp6wHvPe2N5fz2Q";
    const reports = [
      report({
        id: "a",
        wallet,
        reporterFingerprint: "cookie-1",
        connectionFingerprint: "same-connection",
        signerFingerprints: ["signer-a"],
      }),
      report({
        id: "b",
        wallet,
        reporterFingerprint: "cookie-2",
        connectionFingerprint: "same-connection",
        signerFingerprints: ["signer-b"],
      }),
      report({
        id: "c",
        wallet,
        reporterFingerprint: "cookie-3",
        connectionFingerprint: "other-connection",
        signerFingerprints: ["signer-a"],
      }),
    ];
    assert.equal(countReporterGroups(reports), 1);
    assert.equal(summarizeWallets(reports)[0]?.reportCount, 3);
    assert.equal(summarizeWallets(reports)[0]?.flaggedForReview, false);
  });
});

describe("admin fail closed", () => {
  it("refuses admin access when credentials are not configured", () => {
    const previousPassword = process.env.REPORT_ADMIN_PASSWORD;
    const previousSession = process.env.REPORT_ADMIN_SESSION_SECRET;
    delete process.env.REPORT_ADMIN_PASSWORD;
    delete process.env.REPORT_ADMIN_SESSION_SECRET;
    try {
      assert.equal(adminConfigured(), false);
      assert.equal(verifyAdminPassword("anything-at-all"), false);
      const gate = requireAdmin(new Request("http://localhost/api/admin/wallets"));
      assert.equal(gate.ok, false);
      if (!gate.ok) assert.equal(gate.status, 503);
    } finally {
      if (previousPassword === undefined) delete process.env.REPORT_ADMIN_PASSWORD;
      else process.env.REPORT_ADMIN_PASSWORD = previousPassword;
      if (previousSession === undefined) delete process.env.REPORT_ADMIN_SESSION_SECRET;
      else process.env.REPORT_ADMIN_SESSION_SECRET = previousSession;
    }
  });

  it("does not treat reporting as configured without a fingerprint secret", () => {
    const previous = process.env.REPORT_FINGERPRINT_SECRET;
    delete process.env.REPORT_FINGERPRINT_SECRET;
    try {
      assert.equal(reportingConfigured(), false);
    } finally {
      if (previous === undefined) delete process.env.REPORT_FINGERPRINT_SECRET;
      else process.env.REPORT_FINGERPRINT_SECRET = previous;
    }
  });
});

describe("zip export", () => {
  it("writes a zip with the named evidence files", () => {
    const zip = buildZip([
      { name: "README.txt", data: new TextEncoder().encode("manual IC3 export") },
      { name: "reports.json", data: new TextEncoder().encode("{}") },
    ]);
    const text = new TextDecoder().decode(zip);
    assert.equal(zip[0], 0x50);
    assert.equal(zip[1], 0x4b);
    assert.match(text, /README\.txt/);
    assert.match(text, /reports\.json/);
  });
});

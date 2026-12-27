import { REVIEW_THRESHOLD } from "./validate.ts";
import { listReports, type ReportStore } from "./store.ts";
import type { StoredReport, WalletSummary } from "./types.ts";
import { buildZip, type ZipEntry } from "./zip.ts";

export function summarizeWallets(reports: StoredReport[]): WalletSummary[] {
  const byWallet = new Map<string, StoredReport[]>();
  for (const report of reports) {
    const list = byWallet.get(report.wallet) ?? [];
    list.push(report);
    byWallet.set(report.wallet, list);
  }
  const summaries: WalletSummary[] = [];
  for (const [wallet, walletReports] of byWallet) {
    const uniqueReporters = new Set(walletReports.map((report) => report.reporterFingerprint)).size;
    const latestAt = walletReports.reduce(
      (latest, report) => (report.createdAt > latest ? report.createdAt : latest),
      walletReports[0]?.createdAt ?? "",
    );
    summaries.push({
      wallet,
      reportCount: walletReports.length,
      uniqueReporters,
      flaggedForReview: uniqueReporters >= REVIEW_THRESHOLD,
      latestAt,
      mints: [...new Set(walletReports.map((report) => report.mint))],
    });
  }
  summaries.sort((a, b) => {
    if (a.flaggedForReview !== b.flaggedForReview) return a.flaggedForReview ? -1 : 1;
    return b.latestAt.localeCompare(a.latestAt);
  });
  return summaries;
}

export async function loadWalletReports(store: ReportStore, wallet: string): Promise<StoredReport[]> {
  const reports = await listReports(store);
  return reports.filter((report) => report.wallet === wallet);
}

function textBytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

export async function buildWalletExport(store: ReportStore, wallet: string): Promise<Uint8Array | null> {
  const reports = await loadWalletReports(store, wallet);
  if (reports.length === 0) return null;
  const uniqueReporters = new Set(reports.map((report) => report.reporterFingerprint)).size;
  const summary = [
    "KOL Accountability Tracker — private wallet evidence export",
    "This file is for manual review and, if the owner chooses, manual submission through the FBI Internet Crime Complaint Center (https://www.ic3.gov/).",
    "Nothing in this export has been sent to authorities or anyone else.",
    "These are unverified public complaints. They are not a legal finding.",
    "",
    `Wallet: ${wallet}`,
    `Reports: ${reports.length}`,
    `Distinct reporters: ${uniqueReporters}`,
    `Review threshold: ${REVIEW_THRESHOLD} distinct reporters`,
    `Flagged for review: ${uniqueReporters >= REVIEW_THRESHOLD ? "yes" : "no"}`,
    "",
    "Suggested IC3 fields to copy by hand:",
    `- Subject wallet: ${wallet}`,
    `- Coin contracts: ${[...new Set(reports.map((report) => report.mint))].join(", ")}`,
    `- Transaction signatures: ${reports.flatMap((report) => report.transactions.map((tx) => tx.signature)).join(", ")}`,
    "",
    "Reporter narratives:",
    ...reports.map(
      (report, index) =>
        `${index + 1}. ${report.createdAt} · mint ${report.mint}\n${report.promised}\nTransactions: ${report.transactions
          .map((tx) => tx.signature)
          .join(", ")}`,
    ),
  ].join("\n");

  const entries: ZipEntry[] = [
    { name: "README.txt", data: textBytes(summary) },
    {
      name: "reports.json",
      data: textBytes(
        JSON.stringify(
          {
            wallet,
            exportedAt: new Date().toISOString(),
            uniqueReporters,
            reviewThreshold: REVIEW_THRESHOLD,
            reports: reports.map((report) => ({
              id: report.id,
              createdAt: report.createdAt,
              mint: report.mint,
              promised: report.promised,
              transactions: report.transactions,
              attachments: report.attachments,
              shareWithAuthorities: report.shareWithAuthorities,
            })),
          },
          null,
          2,
        ),
      ),
    },
  ];

  for (const report of reports) {
    for (const attachment of report.attachments) {
      const bytes = await store.getBytes(`attachments/${attachment.id}`);
      if (!bytes) continue;
      const ext =
        attachment.contentType === "image/png" ? "png" : attachment.contentType === "image/webp" ? "webp" : "jpg";
      entries.push({
        name: `screenshots/${report.id}-${attachment.id}.${ext}`,
        data: bytes,
      });
    }
  }

  return buildZip(entries);
}

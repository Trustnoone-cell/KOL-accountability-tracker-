import { REVIEW_THRESHOLD } from "./validate.ts";
import { listReports, type ReportStore } from "./store.ts";
import type { StoredReport, WalletSummary } from "./types.ts";
import { buildZip, type ZipEntry } from "./zip.ts";

function reportLinks(report: StoredReport): string[] {
  const links = [
    report.connectionFingerprint || report.reporterFingerprint,
    ...(report.signerFingerprints ?? []),
  ].filter(Boolean);
  return [...new Set(links)];
}

export function countReporterGroups(reports: StoredReport[]): number {
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    const current = parent.get(key) ?? key;
    if (current !== key) {
      const root = find(current);
      parent.set(key, root);
      return root;
    }
    parent.set(key, key);
    return key;
  };
  const union = (left: string, right: string) => {
    const a = find(left);
    const b = find(right);
    if (a !== b) parent.set(b, a);
  };

  for (const report of reports) {
    const links = reportLinks(report);
    if (links.length === 0) {
      find(`report:${report.id}`);
      continue;
    }
    for (const link of links) find(link);
    for (let i = 1; i < links.length; i += 1) union(links[0], links[i]);
  }

  return new Set([...parent.keys()].map((key) => find(key))).size;
}

export function summarizeWallets(reports: StoredReport[]): WalletSummary[] {
  const byWallet = new Map<string, StoredReport[]>();
  for (const report of reports) {
    const list = byWallet.get(report.wallet) ?? [];
    list.push(report);
    byWallet.set(report.wallet, list);
  }
  const summaries: WalletSummary[] = [];
  for (const [wallet, walletReports] of byWallet) {
    const uniqueReporters = countReporterGroups(walletReports);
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
      walletDirectlyInvolvedCount: walletReports.filter((report) =>
        report.transactions.some((tx) => tx.walletInvolved),
      ).length,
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
  const uniqueReporters = countReporterGroups(reports);
  const summary = [
    "KOL Accountability Tracker — private wallet evidence export",
    "This file is for manual review and, if the owner chooses, manual submission through the FBI Internet Crime Complaint Center (https://www.ic3.gov/).",
    "Nothing in this export has been sent to authorities or anyone else.",
    "These are unverified public complaints. They are not a legal finding.",
    "The reporter-group count is not proof of distinct people. Reports are grouped when they share a hashed network connection or a hashed transaction signer.",
    "",
    `Wallet: ${wallet}`,
    `Reports: ${reports.length}`,
    `Distinct reporter groups: ${uniqueReporters}`,
    `Review threshold: ${REVIEW_THRESHOLD} distinct reporter groups`,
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

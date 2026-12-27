import type { ImageKind } from "./validate.ts";
import type { VerifiedTransaction } from "./tx-verify.ts";

export type StoredAttachment = {
  id: string;
  filename: string;
  contentType: ImageKind;
  size: number;
};

export type StoredReport = {
  id: string;
  createdAt: string;
  wallet: string;
  mint: string;
  promised: string;
  transactions: VerifiedTransaction[];
  attachments: StoredAttachment[];
  reporterFingerprint: string;
  shareWithAuthorities: true;
};

export type WalletSummary = {
  wallet: string;
  reportCount: number;
  uniqueReporters: number;
  flaggedForReview: boolean;
  latestAt: string;
  mints: string[];
};

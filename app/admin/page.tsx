import type { Metadata } from "next";
import { AdminReview } from "@/components/admin-review";
import { SiteChrome } from "@/components/site-chrome";

export const metadata: Metadata = {
  title: "Owner review · KOL Accountability Tracker",
  description: "Private review of wallet reports.",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <SiteChrome eyebrow="Owner only" title="Wallet report review">
      <AdminReview />
    </SiteChrome>
  );
}

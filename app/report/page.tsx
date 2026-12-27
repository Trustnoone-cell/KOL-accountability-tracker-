import type { Metadata } from "next";
import { ReportForm } from "@/components/report-form";
import { SiteChrome } from "@/components/site-chrome";

export const metadata: Metadata = {
  title: "Report a wallet · KOL Accountability Tracker",
  description: "Privately report a Solana wallet suspected of scamming people. Reports are not published.",
  robots: { index: false, follow: false },
};

export default function ReportPage() {
  return (
    <SiteChrome eyebrow="Private complaint intake" title="Report a wallet">
      <ReportForm />
    </SiteChrome>
  );
}

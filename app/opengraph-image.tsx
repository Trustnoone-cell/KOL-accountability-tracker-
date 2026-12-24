import { ImageResponse } from "next/og";

export const alt = "KOL Accountability Tracker live pump.fun trader receipts";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#07090d",
          color: "#f8fafc",
          padding: "64px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ color: "#7dd3fc", fontSize: 22, letterSpacing: 4 }}>OPEN-SOURCE MARKET RECORD</div>
          <div style={{ marginTop: 18, fontSize: 64, fontWeight: 700, lineHeight: 1.1 }}>
            KOL Accountability Tracker
          </div>
          <div style={{ marginTop: 22, fontSize: 28, color: "#cbd5e1", lineHeight: 1.35, maxWidth: 980 }}>
            Live pump.fun trader receipts, survival vs. collapse counts, side-by-side comparison, and downloadable
            receipt cards.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8", fontSize: 22 }}>
          <div>kol-accountability-tracker.netlify.app</div>
          <div>Live pump.fun + DexScreener data</div>
        </div>
      </div>
    ),
    size,
  );
}

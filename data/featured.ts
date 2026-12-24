import type { XReceipt } from "@/lib/types";

export const FEATURED = {
  buddhaaaaa: {
    username: "buddhaaaaa",
    wallet: "3VUNtVtjjx5ckUojT7UocJ5fbuAJRsNUXNfTBnPte9vC",
    xUsername: "mofo_chad",
  },
  mickeymantled: {
    username: "mickeymantled",
    wallet: "9z332Pxs4xaz7CdE4sYPEHu9a9qrxcUTkbvMXVo1q1Q8",
    xUsername: "mickeymantled",
  },
} as const;

export type FeaturedBoardEntry = {
  username: string;
  description: string;
};

/** Handles verified live against pump.fun and the app lookup pipeline on 24 Dec 2026. */
export const FEATURED_BOARD: FeaturedBoardEntry[] = [
  {
    username: "buddhaaaaa",
    description: "pump.fun trader linked to X @mofo_chad. Included as a high-volume comparison baseline.",
  },
  {
    username: "mickeymantled",
    description: "Solana meme-coin trader linked to X @mickeymantled. Included as a contrast lookup.",
  },
  {
    username: "cupsey",
    description: "pump.fun trader linked to X @Cupseyy.",
  },
  {
    username: "slingoor",
    description: "pump.fun trader linked to X @slingoorio.",
  },
  {
    username: "trunoest",
    description: "pump.fun trader linked to X @trunoest.",
  },
  {
    username: "megga",
    description: "pump.fun trader linked to X @Megga.",
  },
  {
    username: "cooker",
    description: "pump.fun trader linked to X @CookerFlips.",
  },
  {
    username: "traderpow",
    description: "pump.fun trader linked to X @traderpow.",
  },
];

export const FEATURED_OVERVIEWS: Record<string, string> = {
  buddhaaaaa:
    "High-volume pump.fun trader and competition leaderboard regular whose tracked coin activity shows rapid turnover across many short-lived tokens, with most tracked coins collapsing below $3K market cap or losing liquidity quickly.",
  mofo_chad:
    "High-volume pump.fun trader and competition leaderboard regular whose tracked coin activity shows rapid turnover across many short-lived tokens, with most tracked coins collapsing below $3K market cap or losing liquidity quickly.",
  mickeymantled:
    "Well-known Solana meme-coin trader included as a contrast benchmark, with a smaller set of tracked positions and a higher share of coins retaining active liquidity and market cap.",
};

export const FEATURED_RECEIPTS: Record<string, XReceipt[]> = {
  buddhaaaaa: [
    {
      when: "Dec 23, 2026, 10:13 AM CT",
      coin: "$X (X Coin)",
      mint: "3X1Ht7pFwyFnPpZ9eftXrzscnCJ5HcUj63emegkMpump",
      text: "Reply to @yagiznizipli that pasted the $X contract. Kabal later showed the linked wallet bought $X at 10:09 AM CT the same day.",
      href: "https://x.com/mofo_chad/status/2135770778163712422",
      heldAtSnapshot: null,
      mcAtSnapshot: "$1.9K",
      liqAtSnapshot: null,
    },
  ],
  mofo_chad: [],
  mickeymantled: [
    {
      when: "Dec 22, 2026, 10:57 AM CT",
      coin: "$Cheese (치즈호랑이)",
      mint: "5kMez1eEsZ8FVTaukwrn2vyuGLEXGBCpfK5SRkqPpump",
      text: "Posted the contract on its own.",
      href: "https://x.com/mickeymantled/status/2135419398202724756",
      heldAtSnapshot: "29,572,643.30",
      mcAtSnapshot: "$552.2K",
      liqAtSnapshot: "$56.4K",
    },
    {
      when: "Dec 22, 2026, 8:43 AM CT",
      coin: "$Grinch (The Last Polar Bear)",
      mint: "FmfvfVzs34gWQgCQ2w4qdP8ZBX9JvS3fPFJawJJJ6Ler",
      text: "Replied to @Shibtoken and @cryptocom with the contract. The same contract was posted to @cryptocom and @grok at 7:53 AM CT.",
      href: "https://x.com/mickeymantled/status/2135385771507089835",
      heldAtSnapshot: "0 (none held)",
      mcAtSnapshot: "$148.0K",
      liqAtSnapshot: "$31.1K",
    },
    {
      when: "Dec 20, 2026, 10:00 PM CT",
      coin: "$Cheese (치즈호랑이)",
      mint: "5kMez1eEsZ8FVTaukwrn2vyuGLEXGBCpfK5SRkqPpump",
      text: "Replied to @tblestrn: \"How much harder could I shill here is the ca go buy rn\" followed by the contract.",
      href: "https://x.com/mickeymantled/status/2134861484627005511",
      heldAtSnapshot: "29,572,643.30",
      mcAtSnapshot: "$552.2K",
      liqAtSnapshot: "$56.4K",
    },
    {
      when: "Dec 20, 2026, 4:17 PM CT",
      coin: "$MOUSE (Santa Mouse)",
      mint: "ERNjroUijM8GBfJThTzxX9Fqhe9j62EuHJXhZRiGpz3i",
      text: "Posted \"Ca\" followed by the contract.",
      href: "https://x.com/mickeymantled/status/2134775252593049951",
      heldAtSnapshot: "0 (none held)",
      mcAtSnapshot: "$19.0K",
      liqAtSnapshot: "$8.5K",
    },
    {
      when: "Dec 19, 2026, 4:17 PM CT",
      coin: "$SOUVENIR (Souvenir)",
      mint: "5wSQpQfbdSKs7amvyxa2XTzWXNyionERZWdDWykYm1At",
      text: "Replied to @domiDips, @toly and @souvenirfinance: \"Ca is ...\" followed by the contract.",
      href: "https://x.com/mickeymantled/status/2134412793512358392",
      heldAtSnapshot: "176,609,001.37",
      mcAtSnapshot: "$172.6K",
      liqAtSnapshot: "$28.5K",
    },
    {
      when: "Dec 18, 2026, 3:56 AM CT",
      coin: "$CatFi (CatFi)",
      mint: "5AKD6AqoaHxuePTZUfSkiHM6gpCT4tJ6UMrNwDZGpump",
      text: "Replied to @Cointelegraph: \"CA of the coin he rugged\" followed by the contract. The post names someone else's alleged rug; it is not treated as a call.",
      href: "https://x.com/mickeymantled/status/2133864007962640881",
      heldAtSnapshot: "5,000",
      mcAtSnapshot: "$18.7K",
      liqAtSnapshot: "$12.9K",
    },
    {
      when: "Dec 23, 2026, 6:31 PM CT",
      coin: "$BRO (bro)",
      mint: "2ZdKQhiUjA3oT1d1C8WmsENdfor7k4faPtf2T3SFpump",
      text: "Replied in a thread where the quoted post named the $BRO contract. This receipt records the public reply; it does not by itself prove a buy.",
      href: "https://x.com/mickeymantled/status/2135896114486202438",
      heldAtSnapshot: null,
      mcAtSnapshot: null,
      liqAtSnapshot: null,
    },
  ],
};

FEATURED_RECEIPTS.mofo_chad = FEATURED_RECEIPTS.buddhaaaaa;

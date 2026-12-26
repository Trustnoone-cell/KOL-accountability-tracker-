import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractStatusId, parseCallTimestamp, parseSnowflakeTimestamp, snowflakeToUtcMs } from "./snowflake.ts";

describe("snowflake X URL timestamp parsing", () => {
  it("decodes a status ID with the public Snowflake formula", () => {
    const id = "2135770778163712422";
    const expected = Number((BigInt(id) >> 22n) + 1288834974657n);
    assert.equal(snowflakeToUtcMs(id), expected);
    assert.equal(new Date(expected).toISOString(), "2026-12-23T16:13:28.873Z");
  });

  it("extracts status IDs from x.com and twitter.com URLs", () => {
    assert.equal(extractStatusId("https://x.com/mofo_chad/status/2135770778163712422"), "2135770778163712422");
    assert.equal(
      extractStatusId("https://twitter.com/mickeymantled/status/2135419398202724756?s=20"),
      "2135419398202724756",
    );
    assert.equal(extractStatusId("https://x.com/i/status/2136494618648736059"), "2136494618648736059");
  });

  it("parses a pasted post URL into a UTC timestamp", () => {
    const parsed = parseSnowflakeTimestamp("https://x.com/mofo_chad/status/2135770778163712422");
    assert.ok(parsed);
    assert.equal(parsed?.iso, "2026-12-23T16:13:28.873Z");
  });

  it("accepts a manual UTC timestamp when no status ID is present", () => {
    const parsed = parseCallTimestamp("2026-12-23 16:13");
    assert.ok(parsed);
    assert.equal(parsed?.source, "manual");
    assert.equal(parsed?.iso, "2026-12-23T16:13:00.000Z");
  });
});

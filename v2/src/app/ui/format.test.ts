import { describe, expect, it } from "vitest";
import { recordings, timeAgo } from "./format";

describe("format", () => {
  it.each([
    [10_000, "just now"],
    [5 * 60_000, "5 min ago"],
    [3 * 3600_000, "3 h ago"],
    [24 * 3600_000, "yesterday"],
    [3 * 24 * 3600_000, "3 days ago"],
    [-5000, "just now"],
  ])("timeAgo(%i ms)", (ago, text) => expect(timeAgo(1e12 - ago, 1e12)).toBe(text));

  it("recordings", () => {
    expect(recordings(1)).toBe("1 recording");
    expect(recordings(3)).toBe("3 recordings");
  });
});

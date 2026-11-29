import { describe, expect, it } from "vitest";
import { validateEnvelope } from "../model/envelope";
import { blankSong } from "./blank";

describe("blankSong", () => {
  it("is a valid song with one empty 4-bar section", () => {
    const song = blankSong();
    expect(validateEnvelope({ version: 2, doc: song }).ok).toBe(true);
    expect(song.sections).toHaveLength(1);
    expect(song.sections[0]).toMatchObject({ bars: 4, chords: [] });
    expect(blankSong()).not.toBe(song);
  });
});

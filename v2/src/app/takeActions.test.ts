import { describe, expect, it } from "vitest";
import { BackingTrack, type SectionId, type TakeId } from "../model/schema";
import { STARTERS } from "./starters";
import { deleteTake } from "./takeActions";

describe("deleteTake", () => {
  it("takes the take out of the doc first, then deletes its audio, then forgets it", () => {
    const doc = structuredClone(STARTERS[0]!.doc) as BackingTrack;
    const sectionId = doc.sections[0]!.id as SectionId;
    doc.sections[0]!.loops = [
      {
        id: "t1",
        name: "Take 1",
        bars: 1,
        gain: 1,
        recorded: { key: doc.key, tempo: 120, meter: { beatsPerBar: 4, beatUnit: 4 } },
      } as never,
    ];
    const log: string[] = [];
    deleteTake(doc, sectionId, "t1" as TakeId, {
      editDoc: (d) => log.push(`doc: ${d.sections[0]!.loops?.length ?? 0} takes`),
      deleteAudio: (ids) => log.push(`audio: ${ids.join()}`),
      forget: (id) => log.push(`forget: ${id}`),
    });
    expect(log).toEqual(["doc: 0 takes", "audio: t1", "forget: t1"]);
  });
});

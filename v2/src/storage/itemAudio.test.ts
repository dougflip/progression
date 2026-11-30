import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import type { LoopAudio } from "../model/runtime";
import type { ItemId, TakeId } from "../model/schema";
import { copyTakeAudio } from "./itemAudio";
import { openLoopStore, type LoopStore } from "./loopStore";

const tid = (s: string) => s as TakeId;
const SRC = "src" as ItemId;
const DST = "dst" as ItemId;
const audio = (id: string): LoopAudio => ({
  id: tid(id),
  itemId: SRC,
  blob: new Blob([new Uint8Array([7])], { type: "audio/webm" }),
  mimeType: "audio/webm",
  bar1Ms: 10,
  takeMs: 2000,
});

describe("copyTakeAudio", () => {
  it("copies each take's audio to its new id, owned by the new item", async () => {
    const store = openLoopStore(new IDBFactory());
    await store.put(audio("t1"));
    await store.put(audio("t2"));
    const r = await copyTakeAudio(
      store,
      [
        { from: tid("t1"), to: tid("n1") },
        { from: tid("t2"), to: tid("n2") },
      ],
      DST,
    );
    expect(r).toEqual({ ok: true });
    const got = await store.get(tid("n1"));
    expect(got.ok && got.value.kind === "found" && got.value.audio).toMatchObject({
      id: "n1",
      itemId: "dst",
      bar1Ms: 10,
    });
    // The source keeps its own audio; deleting the copy's item leaves it alone.
    expect(await store.deleteItem(DST)).toEqual({ ok: true, value: 2 });
    expect((await store.get(tid("t1"))).ok).toBe(true);
    expect(await store.get(tid("t1"))).toMatchObject({ value: { kind: "found" } });
  });

  it("a take with no audio here stays missing in the copy", async () => {
    const store = openLoopStore(new IDBFactory());
    const r = await copyTakeAudio(store, [{ from: tid("gone"), to: tid("n1") }], DST);
    expect(r).toEqual({ ok: true });
    expect(await store.get(tid("n1"))).toEqual({ ok: true, value: { kind: "missing" } });
  });

  it("on a failure (e.g. a full disk) removes what it copied, only that, and reports it", async () => {
    const real = openLoopStore(new IDBFactory());
    await real.put(audio("t1"));
    await real.put(audio("t2"));
    // The item already owns audio of its own (a section is being duplicated in it).
    await real.put({ ...audio("own"), itemId: DST });
    let puts = 0;
    const store: LoopStore = {
      ...real,
      put: (a) =>
        ++puts === 2
          ? Promise.resolve({ ok: false, error: { kind: "quotaExceeded" } })
          : real.put(a),
    };
    const r = await copyTakeAudio(
      store,
      [
        { from: tid("t1"), to: tid("n1") },
        { from: tid("t2"), to: tid("n2") },
      ],
      DST,
    );
    expect(r).toEqual({ ok: false, error: { kind: "quotaExceeded" } });
    expect(await real.get(tid("n1"))).toEqual({ ok: true, value: { kind: "missing" } });
    expect(await real.get(tid("own"))).toMatchObject({ value: { kind: "found" } });
  });
});

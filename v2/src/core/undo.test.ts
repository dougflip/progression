import { describe, expect, it } from "vitest";
import { canUndo, pushUndo, undo, UNDO_LIMIT, type UndoStack } from "./undo";

const a = { v: "a" };
const b = { v: "b" };
const c = { v: "c" };
const other = { v: "recorded" };

describe("undo", () => {
  it("steps back over the editor's edits, newest first", () => {
    let stack: UndoStack<object> = [];
    stack = pushUndo(stack, a, b);
    stack = pushUndo(stack, b, c);
    const one = undo(stack, c)!;
    expect(one.doc).toBe(b);
    const two = undo(one.stack, b)!;
    expect(two.doc).toBe(a);
    expect(canUndo(two.stack, a)).toBe(false);
  });

  it("can't undo once something else changed the doc", () => {
    const stack = pushUndo([], a, b);
    expect(canUndo(stack, other)).toBe(false);
    expect(undo(stack, other)).toBeUndefined();
    // The next edit starts a new stack.
    const next = pushUndo(stack, other, c);
    expect(next).toEqual([{ before: other, after: c }]);
  });

  it("ignores edits that changed nothing, and keeps a limit", () => {
    expect(pushUndo([], a, a)).toEqual([]);
    let stack: UndoStack<object> = [];
    let doc: object = a;
    for (let i = 0; i < UNDO_LIMIT + 5; i++) {
      const next = { i };
      stack = pushUndo(stack, doc, next);
      doc = next;
    }
    expect(stack).toHaveLength(UNDO_LIMIT);
  });
});

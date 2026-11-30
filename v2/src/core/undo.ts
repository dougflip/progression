/**
 * The section editor's undo: a stack of the edits it made, each the doc before and
 * after. ↶ puts the doc before the last edit back, but only while the doc is still
 * the one that edit made: anything else that changed the item meanwhile (a take
 * recorded) ends the stack, so undo never removes what it didn't add. Pure; docs are
 * compared by identity (they're immutable values).
 */

export interface UndoEntry<D> {
  before: D;
  after: D;
}

export type UndoStack<D> = readonly UndoEntry<D>[];

/** The deepest an editor's undo goes. */
export const UNDO_LIMIT = 100;

/** `stack` with an edit from `before` to `after` on top (nothing if it changed nothing). */
export function pushUndo<D>(stack: UndoStack<D>, before: D, after: D): UndoStack<D> {
  if (before === after) return stack;
  // A stack the doc has moved away from can't be undone any more: start again.
  const top = stack[stack.length - 1];
  const kept = top && top.after !== before ? [] : stack;
  return [...kept, { before, after }].slice(-UNDO_LIMIT);
}

/** Whether ↶ can undo: the doc is still the one the last edit made. */
export function canUndo<D>(stack: UndoStack<D>, current: D): boolean {
  return stack.length > 0 && stack[stack.length - 1]!.after === current;
}

/** The doc before the last edit, and the stack without it; undefined if it can't undo. */
export function undo<D>(
  stack: UndoStack<D>,
  current: D,
): { doc: D; stack: UndoStack<D> } | undefined {
  if (!canUndo(stack, current)) return undefined;
  return { doc: stack[stack.length - 1]!.before, stack: stack.slice(0, -1) };
}

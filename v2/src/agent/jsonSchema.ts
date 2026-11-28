/**
 * The agent-facing JSON Schema of a share envelope, generated from the Zod schema
 * (the single source). Every named schema export becomes a `$defs` entry under its
 * TypeScript name, so the agent guide and the schema use the same words.
 *
 * JSON Schema can't express the cross-field rules (`superRefine`: sorted chords,
 * arrangement ids, section lengths…); `checkEnvelope` reports those.
 */

import { z } from "zod";
import * as S from "../model/schema";

export function agentJsonSchema(): Record<string, unknown> {
  const names = z.registry<{ id: string }>();
  for (const [name, value] of Object.entries(S)) {
    if (value instanceof z.ZodType && !names.has(value)) names.add(value, { id: name });
  }
  return z.toJSONSchema(S.ShareEnvelope, {
    metadata: names,
    // What an agent writes (defaults not yet applied), not what parsing returns.
    io: "input",
    // Refinements and transforms are checked by the link script instead.
    unrepresentable: "any",
    override(ctx) {
      // A refinement in Zod; as data here, so the agent sees the valid ids.
      if (ctx.zodSchema === S.SampleSetId) ctx.jsonSchema.enum = [...S.SAMPLE_SET_IDS];
    },
  });
}

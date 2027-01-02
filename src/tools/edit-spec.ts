import { z } from 'zod';

import type { SpecDocument } from '../domain.ts';
import { onOneLine } from '../one-line.ts';

/**
 * The arguments of the deprecated name `spec`, without descriptions: its entry
 * stays small because `edit_spec` has them. {@link editSpecInputSchema} is built
 * from these, so the two names cannot take different arguments.
 */
export const specInputSchema = z.strictObject({
  effort: z.string(),
  create: z.boolean().optional(),
  content: z.string().optional(),
  expected_revision: z.string().min(1).optional(),
  root: z.string().optional(),
});

const { shape } = specInputSchema;

export const editSpecInputSchema = z.strictObject({
  effort: shape.effort.describe('Effort slug whose Spec to get or put.'),
  create: shape.create.describe(
    'Start the Effort and its Spec if neither exists. Otherwise an unknown slug fails.',
  ),
  content: shape.content.describe(
    'When set, replace the Spec wholesale (conventionally a document with YAML frontmatter). ' +
      'When omitted, return the current document.',
  ),
  expected_revision: shape.expected_revision.describe(
    'Revision from a prior edit_spec read. Required when overwriting an existing Spec; ' +
      'omitted when creating one.',
  ),
  root: shape.root.describe('Workspace directory. Defaults to the session workspace.'),
});

export type EditSpecInput = z.output<typeof editSpecInputSchema>;

export const editSpecDescription =
  'Get or put a Spec as a whole opaque document (conventionally with YAML frontmatter). ' +
  'Nothing edits a Spec section by section — an Effort may hold both a Map and a Spec. ' +
  'Puts pass expected_revision from a prior read so concurrent sessions cannot clobber each other.';

export const specDescription =
  'Deprecated: call edit_spec, which takes the same arguments. The next major version removes this name.';

export function renderSpec(effort: string, document: SpecDocument): string {
  return [
    `effort: ${onOneLine(effort)}`,
    `spec revision: ${document.revision}`,
    '',
    document.body,
  ].join('\n');
}

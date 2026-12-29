import { z } from 'zod';

import { quoted } from '../one-line.ts';

/**
 * Tags as a tool takes them: each a non-blank string, otherwise kept exactly as
 * given — no folding, trimming or deduplication, which are search's to decide.
 */
export const tagsInput = z
  .array(z.string().refine(value => value.trim() !== '', 'a tag must not be blank'))
  .optional();

/**
 * A tag holding a comma, whitespace, a quote, a control character or a line or
 * paragraph separator is JSON-quoted with every such character escaped, so the
 * list reads back unambiguously and a tag never spans lines or reaches a
 * terminal raw.
 */
export function renderTags(tags: readonly string[]): string {
  return tags.map(tag => (NEEDS_QUOTING.test(tag) ? quoted(tag) : tag)).join(',');
}

const NEEDS_QUOTING = /[\s,"\p{Cc}\u2028\u2029]/u;

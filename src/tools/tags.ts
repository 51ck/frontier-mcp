import { z } from 'zod';

import { quoted } from '../one-line.ts';

const nonBlankTags = z.array(
  z.string().refine(value => value.trim() !== '', 'a tag must not be blank'),
);

/**
 * Tags as a write takes them: each a non-blank string, otherwise kept exactly as
 * given, with no folding, trimming or deduplication.
 */
export const tagsInput = nonBlankTags.optional();

/** Tags to look for. An empty list would ask for nothing, so it is refused. */
export const tagsWanted = nonBlankTags.min(1).optional();

/** Whether a Ticket carrying `held` carries `wanted`: the whole tag, case ignored. */
export function carries(held: readonly string[], wanted: string): boolean {
  return held.some(tag => sameTag(tag) === sameTag(wanted));
}

/** The tags on any of these lists, the one on most lists first, each in the first spelling met. */
export function tagsInUse(lists: readonly (readonly string[])[]): readonly string[] {
  const uses = new Map<string, { readonly tag: string; readonly on: Set<readonly string[]> }>();
  for (const list of lists) {
    for (const tag of list) {
      const use = uses.get(sameTag(tag)) ?? { tag, on: new Set() };
      use.on.add(list);
      uses.set(sameTag(tag), use);
    }
  }
  return [...uses]
    .toSorted(([a, one], [b, other]) => other.on.size - one.on.size || (a < b ? -1 : 1))
    .map(([, { tag }]) => tag);
}

function sameTag(tag: string): string {
  return tag.toLowerCase();
}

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

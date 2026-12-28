/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { diffSequences, type SequenceDiffItem } from './sequence-diff'

export type CatalogJsonDiffLine = SequenceDiffItem

export type CatalogJsonDiff = {
  /** null when there is no current content; only the proposed text is shown. */
  lines: CatalogJsonDiffLine[]
  added: number
  removed: number
  hasCurrent: boolean
  proposedText: string
}

export type CatalogJsonDiffItem =
  | { type: 'line'; index: number }
  | { type: 'fold'; from: number; to: number }

function compareFieldNames(left: string, right: string): number {
  if (left === right) return 0
  return left < right ? -1 : 1
}

function sortedFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedFields)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort(compareFieldNames)
        .map((key) => [
          key,
          sortedFields((value as Record<string, unknown>)[key]),
        ])
    )
  }
  return value
}

/**
 * Current content comes from PostgreSQL jsonb, which does not keep field order, so both sides
 * are compared and shown with fields sorted by name. Array order is meaningful and kept.
 */
export function normalizeCatalogJson(value: unknown): string {
  return JSON.stringify(sortedFields(value), null, 2)
}

export function diffCatalogJson(
  current: unknown,
  proposed: unknown
): CatalogJsonDiff {
  const proposedText = normalizeCatalogJson(proposed)
  const next = proposedText.split('\n')
  if (current === null || current === undefined) {
    return {
      lines: next.map((text) => ({ kind: 'same', text })),
      added: 0,
      removed: 0,
      hasCurrent: false,
      proposedText,
    }
  }
  const previous = normalizeCatalogJson(current).split('\n')
  const lines = diffSequences(previous, next)
  return {
    lines,
    added: lines.filter((line) => line.kind === 'added').length,
    removed: lines.filter((line) => line.kind === 'removed').length,
    hasCurrent: true,
    proposedText,
  }
}

function indentation(text: string): number {
  return text.length - text.trimStart().length
}

function opensContainer(text: string): boolean {
  return /[[{]$/.test(text.trimEnd())
}

/**
 * Lines to show in "changes only" mode: every changed line, `context` lines around it, and the
 * opening line of each enclosing field so a change keeps its path. Other runs fold.
 */
export function foldCatalogJsonDiff(
  lines: CatalogJsonDiffLine[],
  context = 2
): CatalogJsonDiffItem[] {
  // Each line's enclosing opening line, found once with a stack of open containers.
  const parents = new Int32Array(lines.length).fill(-1)
  const open: number[] = []
  lines.forEach((line, index) => {
    const depth = indentation(line.text)
    let top = open.at(-1)
    while (top !== undefined && indentation(lines[top].text) >= depth) {
      open.pop()
      top = open.at(-1)
    }
    parents[index] = top ?? -1
    if (opensContainer(line.text)) open.push(index)
  })
  const visible = Array.from({ length: lines.length }, () => false)
  const ancestorMarked = Array.from({ length: lines.length }, () => false)
  lines.forEach((line, index) => {
    if (line.kind === 'same') return
    for (
      let near = Math.max(0, index - context);
      near <= Math.min(lines.length - 1, index + context);
      near += 1
    ) {
      visible[near] = true
    }
    // Stop at the first parent already marked: its own parents are marked too.
    for (
      let parent = parents[index];
      parent >= 0 && !ancestorMarked[parent];
      parent = parents[parent]
    ) {
      ancestorMarked[parent] = true
      visible[parent] = true
    }
  })
  const items: CatalogJsonDiffItem[] = []
  let index = 0
  while (index < lines.length) {
    if (visible[index]) {
      items.push({ type: 'line', index })
      index += 1
      continue
    }
    const from = index
    while (index < lines.length && !visible[index]) index += 1
    items.push({ type: 'fold', from, to: index - 1 })
  }
  return items
}

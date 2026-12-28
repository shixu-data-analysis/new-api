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

/** One item of either sequence: in both, only in the first, or only in the second. */
export type SequenceDiffItem = {
  kind: 'same' | 'removed' | 'added'
  text: string
}

/**
 * Furthest-reaching overlap of the forward and backward Myers searches ("middle snake") for
 * left[aLo, aHi) and right[bLo, bHi). Positions in the result are relative to aLo and bLo.
 */
function middleSnake(
  left: string[],
  aLo: number,
  aHi: number,
  right: string[],
  bLo: number,
  bHi: number,
  forward: Int32Array,
  backward: Int32Array
): { startX: number; startY: number; endX: number; endY: number } {
  const n = aHi - aLo
  const m = bHi - bLo
  const delta = n - m
  const odd = (delta & 1) !== 0
  const max = Math.ceil((n + m) / 2)
  const offset = max + 1
  // The buffers are shared by the whole recursion; only the start of each search needs a value,
  // every other read is of an entry written earlier in this call.
  forward[offset + 1] = 0
  backward[offset + 1] = 0
  for (let d = 0; d <= max; d += 1) {
    for (let k = -d; k <= d; k += 2) {
      let x =
        k === -d ||
        (k !== d && forward[offset + k - 1] < forward[offset + k + 1])
          ? forward[offset + k + 1]
          : forward[offset + k - 1] + 1
      let y = x - k
      const startX = x
      const startY = y
      while (x < n && y < m && left[aLo + x] === right[bLo + y]) {
        x += 1
        y += 1
      }
      forward[offset + k] = x
      const c = delta - k
      if (odd && c >= -(d - 1) && c <= d - 1 && x + backward[offset + c] >= n) {
        return { startX, startY, endX: x, endY: y }
      }
    }
    for (let c = -d; c <= d; c += 2) {
      let x =
        c === -d ||
        (c !== d && backward[offset + c - 1] < backward[offset + c + 1])
          ? backward[offset + c + 1]
          : backward[offset + c - 1] + 1
      let y = x - c
      const startX = x
      const startY = y
      while (x < n && y < m && left[aHi - 1 - x] === right[bHi - 1 - y]) {
        x += 1
        y += 1
      }
      backward[offset + c] = x
      const k = delta - c
      if (!odd && k >= -d && k <= d && x + forward[offset + k] >= n) {
        return {
          startX: n - x,
          startY: m - y,
          endX: n - startX,
          endY: m - startY,
        }
      }
    }
  }
  // Unreachable: the searches always meet by d = ceil((n + m) / 2).
  return { startX: 0, startY: 0, endX: 0, endY: 0 }
}

/**
 * Sub-problems up to this many cells use the plain dynamic-programming table. Myers takes about D²
 * steps, so a short side against a long one (D close to the long length) is far faster here; the
 * shorter side then has at most 2048 items, so lengths fit in 16 bits (at most about 8 MB).
 */
const tableDiffCells = 4_194_304

function tableDiff(
  left: string[],
  aLo: number,
  aHi: number,
  right: string[],
  bLo: number,
  bHi: number,
  out: SequenceDiffItem[]
): void {
  const n = aHi - aLo
  const m = bHi - bLo
  const width = m + 1
  const lengths = new Uint16Array((n + 1) * width)
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      lengths[i * width + j] =
        left[aLo + i] === right[bLo + j]
          ? lengths[(i + 1) * width + j + 1] + 1
          : Math.max(lengths[(i + 1) * width + j], lengths[i * width + j + 1])
    }
  }
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && left[aLo + i] === right[bLo + j]) {
      out.push({ kind: 'same', text: left[aLo + i] })
      i += 1
      j += 1
    } else if (
      j >= m ||
      (i < n && lengths[(i + 1) * width + j] >= lengths[i * width + j + 1])
    ) {
      out.push({ kind: 'removed', text: left[aLo + i] })
      i += 1
    } else {
      out.push({ kind: 'added', text: right[bLo + j] })
      j += 1
    }
  }
}

/**
 * Exact longest common subsequence by linear-space Myers (divide at the middle snake):
 * O((n+m)·D) time and O(n+m) memory, where D is the number of changed items.
 */
function myersDiff(
  left: string[],
  right: string[],
  aLo: number,
  aHi: number,
  bLo: number,
  bHi: number,
  out: SequenceDiffItem[],
  forward: Int32Array,
  backward: Int32Array
): void {
  while (aLo < aHi && bLo < bHi && left[aLo] === right[bLo]) {
    out.push({ kind: 'same', text: left[aLo] })
    aLo += 1
    bLo += 1
  }
  let suffix = 0
  while (
    aHi - suffix > aLo &&
    bHi - suffix > bLo &&
    left[aHi - 1 - suffix] === right[bHi - 1 - suffix]
  ) {
    suffix += 1
  }
  aHi -= suffix
  bHi -= suffix
  if (aLo === aHi || bLo === bHi) {
    for (let x = aLo; x < aHi; x += 1) {
      out.push({ kind: 'removed', text: left[x] })
    }
    for (let y = bLo; y < bHi; y += 1) {
      out.push({ kind: 'added', text: right[y] })
    }
  } else if ((aHi - aLo) * (bHi - bLo) <= tableDiffCells) {
    tableDiff(left, aLo, aHi, right, bLo, bHi, out)
  } else {
    const snake = middleSnake(
      left,
      aLo,
      aHi,
      right,
      bLo,
      bHi,
      forward,
      backward
    )
    myersDiff(
      left,
      right,
      aLo,
      aLo + snake.startX,
      bLo,
      bLo + snake.startY,
      out,
      forward,
      backward
    )
    for (let x = snake.startX; x < snake.endX; x += 1) {
      out.push({ kind: 'same', text: left[aLo + x] })
    }
    myersDiff(
      left,
      right,
      aLo + snake.endX,
      aHi,
      bLo + snake.endY,
      bHi,
      out,
      forward,
      backward
    )
  }
  for (let index = 0; index < suffix; index += 1) {
    out.push({ kind: 'same', text: left[aHi + index] })
  }
}

/** Within each run of changed items, removed ones come before added ones. */
function removedFirst(items: SequenceDiffItem[]): SequenceDiffItem[] {
  const result: SequenceDiffItem[] = []
  for (let index = 0; index < items.length; ) {
    if (items[index].kind === 'same') {
      result.push(items[index])
      index += 1
      continue
    }
    const run: SequenceDiffItem[] = []
    while (index < items.length && items[index].kind !== 'same') {
      run.push(items[index])
      index += 1
    }
    // Append one by one: spreading a long run into push() exceeds the engine's argument limit.
    for (const item of run) if (item.kind === 'removed') result.push(item)
    for (const item of run) if (item.kind === 'added') result.push(item)
  }
  return result
}

/**
 * The two sequences merged into one, unchanged items once. What an item is, a line of JSON or a word of a prompt, is the
 * caller's choice.
 */
export function diffSequences(
  previous: string[],
  next: string[]
): SequenceDiffItem[] {
  let prefix = 0
  while (
    prefix < previous.length &&
    prefix < next.length &&
    previous[prefix] === next[prefix]
  ) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < previous.length - prefix &&
    suffix < next.length - prefix &&
    previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
  ) {
    suffix += 1
  }
  const left = previous.slice(prefix, previous.length - suffix)
  const right = next.slice(prefix, next.length - suffix)
  const raw: SequenceDiffItem[] = []
  // Every sub-problem is smaller, so buffers sized for the whole problem serve all of them.
  const size = 2 * Math.ceil((left.length + right.length) / 2) + 3
  myersDiff(
    left,
    right,
    0,
    left.length,
    0,
    right.length,
    raw,
    new Int32Array(size),
    new Int32Array(size)
  )
  const same = (text: string) => ({ kind: 'same' as const, text })
  return [
    ...next.slice(0, prefix).map(same),
    ...removedFirst(raw),
    ...next.slice(next.length - suffix).map(same),
  ]
}

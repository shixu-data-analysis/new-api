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

export interface PromptDiff {
  /** Neighbouring words and characters of one kind joined. */
  segments: SequenceDiffItem[]
  /** Places where the two texts differ; a replacement is one. */
  changes: number
}

const WORD = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{N}\p{M}]+$/u
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/**
 * The units a prompt is compared by. A word of an alphabetic script is one, so a changed word reads as a whole; every
 * other character as read, such as a CJK ideograph, a joined emoji or a line break, is one of its own.
 */
function promptUnits(prompt: string): string[] {
  const units: string[] = []
  let word = ''
  // Windows and other line breaks look the same, so they are not a difference.
  for (const { segment } of graphemes.segment(
    prompt.replaceAll('\r\n', '\n')
  )) {
    if (WORD.test(segment)) {
      word += segment
      continue
    }
    if (word) units.push(word)
    word = ''
    units.push(segment)
  }
  if (word) units.push(word)
  return units
}

/** What changed from one prompt to another, word by word, or character by character in Chinese and Japanese. */
export function diffPrompts(previous: string, next: string): PromptDiff {
  const segments: SequenceDiffItem[] = []
  let changes = 0
  let units: string[] = []
  const close = () => {
    const last = segments.at(-1)
    if (last) last.text = units.join('')
  }
  for (const item of diffSequences(promptUnits(previous), promptUnits(next))) {
    const last = segments.at(-1)
    if (last?.kind === item.kind) {
      units.push(item.text)
      continue
    }
    if (item.kind !== 'same' && (!last || last.kind === 'same')) changes += 1
    close()
    segments.push({ kind: item.kind, text: '' })
    units = [item.text]
  }
  close()
  return { segments, changes }
}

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
import { describe, expect, it } from 'vitest'

import { diffPrompts } from '../prompt-diff'

const side = (
  diff: ReturnType<typeof diffPrompts>,
  hidden: 'removed' | 'added'
) =>
  diff.segments
    .filter((segment) => segment.kind !== hidden)
    .map((segment) => segment.text)
    .join('')

describe('prompt diff', () => {
  it('finds no change between equal prompts, and none between empty ones', () => {
    expect(diffPrompts('雪山 at dusk', '雪山 at dusk')).toEqual({
      segments: [{ kind: 'same', text: '雪山 at dusk' }],
      changes: 0,
    })
    expect(diffPrompts('', '')).toEqual({ segments: [], changes: 0 })
  })

  it('marks changed Chinese characters only, and a replacement as one change', () => {
    expect(diffPrompts('穿红色斗篷的少女', '穿蓝色斗篷的少女')).toEqual({
      segments: [
        { kind: 'same', text: '穿' },
        { kind: 'removed', text: '红' },
        { kind: 'added', text: '蓝' },
        { kind: 'same', text: '色斗篷的少女' },
      ],
      changes: 1,
    })
  })

  it('marks a changed word of an alphabetic script as a whole', () => {
    expect(diffPrompts('a red car', 'a rod car').segments).toEqual([
      { kind: 'same', text: 'a ' },
      { kind: 'removed', text: 'red' },
      { kind: 'added', text: 'rod' },
      { kind: 'same', text: ' car' },
    ])
  })

  it('counts each place and keeps both texts whole, with line breaks and emoji', () => {
    const previous = '【设定】\n@图片9 尾帧👩‍🚀，白天。\n镜头推进'
    const next = '【设定】\n白天！\n镜头推进，渐暗'
    const diff = diffPrompts(previous, next)
    expect(side(diff, 'added')).toBe(previous)
    expect(side(diff, 'removed')).toBe(next)
    expect(diff.changes).toBe(3)
  })

  it('replaces a joined emoji, a skin tone or a flag as a whole', () => {
    for (const [previous, next] of [
      ['👩‍🚀', '👩‍🎨'],
      ['👍🏻', '👍🏿'],
      ['🇨🇳', '🇨🇦'],
    ]) {
      expect(diffPrompts(`好${previous}好`, `好${next}好`).segments).toEqual([
        { kind: 'same', text: '好' },
        { kind: 'removed', text: previous },
        { kind: 'added', text: next },
        { kind: 'same', text: '好' },
      ])
    }
  })

  it('counts an added line break, and not a Windows one for another', () => {
    expect(diffPrompts('一二', '一\n二').changes).toBe(1)
    expect(diffPrompts('一\r\n二', '一\n二').changes).toBe(0)
  })

  it('shows a text that only one side has as one change', () => {
    expect(diffPrompts('', '新内容')).toEqual({
      segments: [{ kind: 'added', text: '新内容' }],
      changes: 1,
    })
  })
})

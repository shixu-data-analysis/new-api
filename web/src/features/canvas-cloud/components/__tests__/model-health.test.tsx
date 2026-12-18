/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
See the GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License along with this program.
If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { CanvasCatalogMetrics } from '../../types'
import { ModelHealth } from '../ModelHealth'

type ModelMetrics = CanvasCatalogMetrics['items'][number]

const FROM = '2026-12-18T10:30:00.000Z'
const emptyHours = () =>
  Array.from({ length: 24 }, () => ({ succeeded: 0, failed: 0 }))
const metrics = (item: Partial<ModelMetrics> = {}): ModelMetrics => ({
  modelKey: 'canvas.video.clip',
  successRatePercent: 97.5,
  averageDurationSeconds: 138,
  hours: emptyHours(),
  ...item,
})
const clock = (time: number) =>
  new Intl.DateTimeFormat('en', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(time)
const bars = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('[data-hour]'),
]
const bar = (container: HTMLElement, index: number) => {
  const element = container.querySelector<HTMLElement>(`[data-hour="${index}"]`)
  if (!element) throw new Error(`No bar for hour ${index}`)
  return element
}

describe('model health (MODEL-CARD-HEALTH-001)', () => {
  it('names the rate with one decimal and the average run time for assistive technology', () => {
    render(<ModelHealth metrics={metrics()} from={FROM} />)
    expect(
      screen.getByRole('group', {
        name: 'Success rate in the last 24 hours 97.5%, average run time 2 min 18 s',
      })
    ).toBeVisible()
    expect(screen.getByText('97.5%')).not.toHaveClass('text-warning')
  })

  it('colors each hour by its own rate: green from 95 %, amber from 80 %, red below, gray without results', () => {
    const hours = emptyHours()
    hours[0] = { succeeded: 19, failed: 1 }
    hours[22] = { succeeded: 4, failed: 1 }
    hours[23] = { succeeded: 3, failed: 7 }
    const { container } = render(
      <ModelHealth metrics={metrics({ hours })} from={FROM} />
    )
    const levels = bars(container).map((bar) => bar.dataset.level)
    expect(levels).toHaveLength(24)
    expect([levels[0], levels[1], levels[22], levels[23]]).toEqual([
      'ok',
      'none',
      'warn',
      'bad',
    ])
  })

  it('colors the rate only below 95 %', () => {
    const { rerender } = render(
      <ModelHealth
        metrics={metrics({ successRatePercent: 94.9 })}
        from={FROM}
      />
    )
    expect(screen.getByText('94.9%')).toHaveClass('text-warning')
    rerender(
      <ModelHealth
        metrics={metrics({ successRatePercent: 79.9 })}
        from={FROM}
      />
    )
    expect(screen.getByText('79.9%')).toHaveClass('text-destructive')
  })

  it('shows the hovered hour with its counts and rate, and the last hour up to now', async () => {
    const hours = emptyHours()
    hours[5] = { succeeded: 39, failed: 1 }
    const { container } = render(
      <ModelHealth
        metrics={metrics({ hours, successRatePercent: 90 })}
        from={FROM}
      />
    )
    const start = Date.parse(FROM) + 5 * 3_600_000
    fireEvent.mouseOver(bar(container, 5))
    expect(
      await screen.findByText(`${clock(start)}–${clock(start + 3_600_000)}`)
    ).toBeVisible()
    expect(screen.getByText('39')).toBeVisible()
    expect(screen.getByText('97.5%')).toBeVisible()

    fireEvent.mouseOver(bar(container, 23))
    expect(
      await screen.findByText(
        `${clock(Date.parse(FROM) + 23 * 3_600_000)} – now`
      )
    ).toBeVisible()
    expect(screen.getByText('No results')).toBeVisible()
  })

  it('shows dashes and gray bars while the metrics are missing', () => {
    const { container } = render(
      <ModelHealth metrics={undefined} from={undefined} />
    )
    expect(screen.getAllByText('—')).toHaveLength(2)
    expect(new Set(bars(container).map((bar) => bar.dataset.level))).toEqual(
      new Set(['none'])
    )
    fireEvent.mouseOver(bar(container, 3))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})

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
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

import { formatElapsed } from '../task-elapsed'
import type { CanvasCatalogMetrics } from '../types'
import { CanvasTooltip, CanvasTooltipRows } from './CanvasTooltip'

type ModelMetrics = CanvasCatalogMetrics['items'][number]
type HealthLevel = 'ok' | 'warn' | 'bad' | 'none'

const HOURS = 24
const HOUR_MS = 3_600_000

// The rate as shown, one decimal; green from 95 %, amber from 80 %, red below. The Canvas client uses the same steps.
function healthLevel(percent: number | null | undefined): HealthLevel {
  if (typeof percent !== 'number') return 'none'
  if (percent >= 95) return 'ok'
  return percent >= 80 ? 'warn' : 'bad'
}

function hourPercent(hour: { succeeded: number; failed: number }) {
  const total = hour.succeeded + hour.failed
  return total === 0 ? null : Math.round((hour.succeeded * 1000) / total) / 10
}

const barClassName: Record<HealthLevel, string> = {
  ok: 'bg-success',
  warn: 'bg-warning',
  bad: 'bg-destructive',
  none: 'bg-foreground/10',
}

/**
 * A model card's last 24 hours (MODEL-CARD-HEALTH-001): the success rate over one bar per hour, and the average run time.
 * The strip has one tooltip that follows the hovered bar, so a page of cards adds one tooltip per card, not one per hour.
 * `metrics` is undefined while they load or when they failed; the block then shows dashes and gray bars.
 */
export function ModelHealth(props: {
  metrics: ModelMetrics | undefined
  from: string | undefined
}) {
  const { t, i18n } = useTranslation()
  const [hoveredHour, setHoveredHour] = useState<number | null>(null)
  const percent = props.metrics?.successRatePercent
  const rate = typeof percent === 'number' ? `${percent.toFixed(1)}%` : '—'
  const seconds = props.metrics?.averageDurationSeconds
  const time =
    typeof seconds === 'number' ? formatElapsed(seconds * 1000, t) : '—'
  const rateLevel = healthLevel(percent)
  const hours = Array.from({ length: HOURS }, (_, index) => {
    const counts = props.metrics?.hours[index] ?? { succeeded: 0, failed: 0 }
    return { ...counts, level: healthLevel(hourPercent(counts)) }
  })
  const from = props.from ? Date.parse(props.from) : Number.NaN

  const hoveredCounts = hoveredHour === null ? undefined : hours[hoveredHour]
  let hourContent: ReactNode = null
  if (
    hoveredHour !== null &&
    hoveredCounts &&
    props.metrics &&
    !Number.isNaN(from)
  ) {
    // Built for the hovered hour only: the cards re-render every minute, and a formatter per card each time is wasted.
    const clock = new Intl.DateTimeFormat(
      toIntlLocale(i18n.resolvedLanguage || i18n.language),
      { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    )
    const start = from + hoveredHour * HOUR_MS
    const title =
      hoveredHour === HOURS - 1
        ? t('{{start}} – now', { start: clock.format(start) })
        : `${clock.format(start)}–${clock.format(start + HOUR_MS)}`
    const hourRate = hourPercent(hoveredCounts)
    hourContent = (
      <span className='grid gap-1.5'>
        <span className='font-medium'>{title}</span>
        {hourRate === null ? (
          <span>{t('No results')}</span>
        ) : (
          <CanvasTooltipRows
            rows={[
              { label: t('Successes'), value: hoveredCounts.succeeded },
              { label: t('Failures'), value: hoveredCounts.failed },
              { label: t('Success rate'), value: `${hourRate.toFixed(1)}%` },
            ]}
          />
        )}
      </span>
    )
  }

  return (
    <div
      role='group'
      aria-label={t(
        'Success rate in the last 24 hours {{rate}}, average run time {{time}}',
        { rate, time }
      )}
      className='flex flex-wrap items-end gap-x-11 gap-y-2 pt-1 text-xs tabular-nums'
    >
      <div className='grid gap-1'>
        <CanvasTooltip
          content={
            <span className='grid gap-1'>
              <span className='font-medium'>{t('Last 24 hours')}</span>
              <span>
                {t(
                  'Failures caused by the request, such as content review rejections, are not counted'
                )}
              </span>
            </span>
          }
        >
          <div className='flex items-baseline justify-between gap-3'>
            <span className='text-muted-foreground'>{t('Success rate')}</span>
            <b
              className={cn(
                'font-semibold',
                rateLevel === 'warn' && 'text-warning',
                rateLevel === 'bad' && 'text-destructive'
              )}
            >
              {rate}
            </b>
          </div>
        </CanvasTooltip>
        <CanvasTooltip
          content={hourContent}
          open={hourContent !== null}
          onOpenChange={(open) => {
            if (!open) setHoveredHour(null)
          }}
        >
          <div
            aria-hidden='true'
            className='flex h-[9px] gap-[1.5px]'
            onMouseOver={(event) => {
              const index = (event.target as HTMLElement).dataset.hour
              if (index !== undefined) setHoveredHour(Number(index))
            }}
            onMouseLeave={() => setHoveredHour(null)}
          >
            {hours.map((hour, index) => (
              <i
                // The bars are the fixed hours of the window, in order.
                // eslint-disable-next-line react/no-array-index-key
                key={index}
                data-hour={index}
                data-level={hour.level}
                className={cn(
                  'w-[3px] shrink-0 rounded-[1px]',
                  barClassName[hour.level],
                  index === hoveredHour &&
                    'outline-foreground outline-1 outline-offset-1'
                )}
              />
            ))}
          </div>
        </CanvasTooltip>
      </div>
      <div className='grid gap-1'>
        <span className='text-muted-foreground'>{t('Average run time')}</span>
        <b className='leading-[9px] font-semibold'>{time}</b>
      </div>
    </div>
  )
}

/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { toIntlLocale } from '@/i18n/languages'

import { formatExactPointQuantity } from '../number-format'
import { RECOVERY_REASON_MAX_LENGTH } from '../result-recovery'
import type { CanvasAdminResultRecoveryCharge } from '../types'

/** What the customer pays for the delivered results: Cloud's calculation, which the administrator may change with a reason. */
export function RecoveryPoints(props: {
  /** What the task holds for all results that can be delivered. */
  heldPoints: string
  /** The points of every chosen result were released: nothing is deducted, and nothing can be entered. */
  free: boolean
  /** Names the free results when others are charged; null otherwise. */
  freeResults: string | null
  /** The administrator reads the billed seconds at the provider and enters them. */
  asksSeconds: boolean
  /** Null while Cloud works the points out. */
  charge: CanvasAdminResultRecoveryCharge | null
  failed: boolean
  onRetry: () => void
  seconds: string
  secondsInvalid: boolean
  onSecondsChange: (value: string) => void
  typed: string | null
  points: string | null
  onPointsChange: (value: string) => void
  changed: boolean
  reason: string
  onReasonChange: (value: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { asksSeconds, charge, heldPoints, points, typed } = props
  /** Half-typed seconds are no mistake yet. */
  const [secondsLeft, setSecondsLeft] = useState(false)
  const secondsInvalid = props.secondsInvalid && secondsLeft
  const locale = toIntlLocale(i18n.language)
  const format = (value: string) => formatExactPointQuantity(value, locale)
  let summary = t('Frozen {{points}}', {
    points: format(heldPoints),
  })
  if (charge && points !== null) {
    const released =
      BigInt(charge.releasedPoints) + BigInt(charge.maxPoints) - BigInt(points)
    if (released > 0n) {
      summary = t('Frozen {{points}} · releases {{released}}', {
        points: format(heldPoints),
        released: format(released.toString()),
      })
    } else if (released < 0n) {
      summary = t('Frozen {{points}} · deducts {{extra}} more', {
        points: format(heldPoints),
        extra: format((-released).toString()),
      })
    }
  }
  const invalid = charge !== null && typed !== null && points === null
  let problem = ''
  if (invalid) {
    problem = t('Enter a whole number from 0 to {{max}}.', {
      max: format(charge.maxPoints),
    })
  } else if (charge?.calculatedPoints === null && typed === null) {
    problem = t(
      'Enter the seconds billed by the provider, or the points to deduct.'
    )
  } else if (charge?.usageUnknown && typed === null) {
    problem = t('Actual usage is unknown. Check it at the provider.')
  }
  if (props.failed) {
    return (
      <div className='flex items-center gap-3 border-t pt-4 text-sm'>
        <p className='text-destructive' role='alert'>
          {t('Unable to calculate the points')}
        </p>
        <Button
          type='button'
          variant='outline'
          size='sm'
          onClick={props.onRetry}
        >
          {t('Retry')}
        </Button>
      </div>
    )
  }
  const releasesOthers =
    charge && charge.releasedOutputIndices.length > 0 ? (
      <p className='text-muted-foreground text-xs'>
        {t(
          '{{count}} other results are not delivered; their points are released',
          {
            count: charge.releasedOutputIndices.length,
          }
        )}
      </p>
    ) : null
  const freeNotice = props.freeResults
    ? t(
        '{{results}}: delivered free of charge. The canvas does not update by itself: tell the customer to download from the task records.',
        { results: props.freeResults }
      )
    : null
  const secondsProblem = secondsInvalid
    ? t('Enter seconds above 0 with at most 3 decimals.')
    : ''
  if (props.free) {
    return (
      <div className='space-y-3 border-t pt-4'>
        <p className='text-sm'>
          {t(
            'Delivered free of charge. The canvas does not update by itself: tell the customer to download the result from the task records.'
          )}
        </p>
        {releasesOthers}
      </div>
    )
  }
  return (
    <div className='space-y-3 border-t pt-4'>
      <div
        className={asksSeconds ? 'grid items-start gap-3 sm:grid-cols-2' : ''}
      >
        {asksSeconds ? (
          <div className='space-y-1.5'>
            <label
              htmlFor='recovery-seconds'
              className='block min-h-5 text-sm leading-5 font-medium'
            >
              {t('Seconds billed by the provider')}
            </label>
            <Input
              id='recovery-seconds'
              inputMode='decimal'
              autoComplete='off'
              placeholder={t('Leave empty if unknown')}
              value={props.seconds}
              onBlur={() => setSecondsLeft(true)}
              aria-invalid={secondsInvalid}
              aria-describedby={
                secondsProblem ? 'recovery-seconds-problem' : undefined
              }
              onChange={(event) => {
                if (/^\d*\.?\d{0,3}$/.test(event.target.value)) {
                  props.onSecondsChange(event.target.value)
                }
              }}
            />
            {secondsProblem ? (
              <p
                id='recovery-seconds-problem'
                className='text-destructive text-xs'
                role='alert'
              >
                {secondsProblem}
              </p>
            ) : null}
          </div>
        ) : null}
        <div className='space-y-1.5'>
          <div className='flex min-h-5 flex-wrap items-center justify-between gap-x-2'>
            <label htmlFor='recovery-points' className='text-sm font-medium'>
              {t('Deduct points')}
            </label>
            <span className='text-muted-foreground text-xs tabular-nums'>
              {summary}
            </span>
          </div>
          <Input
            id='recovery-points'
            className='tabular-nums'
            inputMode='numeric'
            autoComplete='off'
            disabled={charge === null && typed === null}
            value={typed ?? charge?.calculatedPoints ?? ''}
            aria-invalid={invalid}
            aria-describedby={problem ? 'recovery-points-problem' : undefined}
            onChange={(event) => {
              if (/^\d{0,15}$/.test(event.target.value)) {
                props.onPointsChange(event.target.value)
              }
            }}
          />
          {problem ? (
            <p
              id='recovery-points-problem'
              className='text-destructive text-xs'
              role='alert'
            >
              {problem}
            </p>
          ) : null}
        </div>
      </div>
      {freeNotice ? <p className='text-sm'>{freeNotice}</p> : null}
      {releasesOthers}
      {props.changed ? (
        <div className='space-y-1'>
          <label htmlFor='recovery-reason' className='text-sm font-medium'>
            {t('Reason for the change')}
          </label>
          <span aria-hidden='true' className='text-destructive text-sm'>
            {' *'}
          </span>
          <Textarea
            id='recovery-reason'
            aria-required='true'
            value={props.reason}
            maxLength={RECOVERY_REASON_MAX_LENGTH}
            onChange={(event) => props.onReasonChange(event.target.value)}
          />
        </div>
      ) : null}
    </div>
  )
}

/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { formatExactPointQuantity } from '../number-format'
import { recoveryFailureReasons } from '../result-recovery'
import { taskErrorCategoryLabels } from '../task-error-categories'
import type { CanvasAdminTaskResultRecovery } from '../types'

const statusLabels: Record<CanvasAdminTaskResultRecovery['status'], string> = {
  PENDING: 'Waiting for the executor',
  APPLIED: 'Results delivered',
  FAILED: 'Results not delivered',
}

/** What administrators asked to deliver, each request with its points and how the executor ended it. */
export function RecoveryRecords(props: {
  recoveries: CanvasAdminTaskResultRecovery[]
  locale: string | undefined
  formatTime: (value: string) => string
}) {
  const { t } = useTranslation()
  const result = (outputIndex: number) =>
    t('Result {{position}}', { position: outputIndex + 1 })
  const failure = (code: string) =>
    t(
      recoveryFailureReasons[code] ??
        taskErrorCategoryLabels[code] ??
        'Unknown error category'
    )
  const sourceOf = (item: CanvasAdminTaskResultRecovery['items'][number]) =>
    item.fileName === null
      ? (item.resultUrl ?? item.upstreamTaskId)
      : t('Uploaded file: {{name}}', { name: item.fileName })
  const points = (recovery: CanvasAdminTaskResultRecovery) => {
    if (recovery.chargedPoints === null || recovery.status === 'FAILED') {
      return null
    }
    const free = recovery.items.filter((item) => item.released)
    if (free.length === recovery.items.length) return t('Free delivery')
    const values = {
      points: formatExactPointQuantity(recovery.chargedPoints, props.locale),
    }
    const changed =
      recovery.calculatedPoints !== null &&
      recovery.calculatedPoints !== recovery.chargedPoints
    const charged = changed
      ? t('Deduct {{points}} points · calculated {{calculated}}', {
          ...values,
          calculated: formatExactPointQuantity(
            recovery.calculatedPoints as string,
            props.locale
          ),
        })
      : t('Deduct {{points}} points', values)
    return [
      charged,
      ...free.map((item) =>
        t('Result {{position}}: {{state}}', {
          position: item.outputIndex + 1,
          state: t('Free delivery'),
        })
      ),
    ].join(' · ')
  }
  return (
    <ul className='divide-y text-sm'>
      {props.recoveries.map((recovery) => {
        const failedItems = recovery.items.filter(
          (item) => item.failureReasonCode
        )
        return (
          <li key={recovery.id} className='space-y-1 py-3 first:pt-0'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <span className='font-medium'>
                {recovery.items
                  .map((item) => result(item.outputIndex))
                  .join(' · ')}
              </span>
              <span
                className={cn(
                  recovery.status === 'FAILED'
                    ? 'text-destructive'
                    : 'text-muted-foreground'
                )}
              >
                {t(statusLabels[recovery.status])}
              </span>
            </div>
            {failedItems.map((item) => (
              <p key={item.outputIndex} className='text-destructive'>
                {t('Result {{position}}: {{state}}', {
                  position: item.outputIndex + 1,
                  state: failure(item.failureReasonCode as string),
                })}
              </p>
            ))}
            {failedItems.length === 0 && recovery.failureReasonCode ? (
              <p className='text-destructive'>
                {failure(recovery.failureReasonCode)}
              </p>
            ) : null}
            {points(recovery) ? <p>{points(recovery)}</p> : null}
            {recovery.status === 'APPLIED' &&
            recovery.items.some((item) => item.released) ? (
              <p>
                {t(
                  'Delivered free of charge. The canvas does not update by itself: tell the customer to download the result from the task records.'
                )}
              </p>
            ) : null}
            {recovery.items.map((item) =>
              sourceOf(item) ? (
                <p
                  key={item.outputIndex}
                  className='font-mono text-xs [overflow-wrap:anywhere]'
                >
                  {sourceOf(item)}
                </p>
              ) : null
            )}
            {recovery.reason ? (
              <p className='[overflow-wrap:anywhere]'>{recovery.reason}</p>
            ) : null}
            <p className='text-muted-foreground text-xs'>
              {t('Submitted by {{name}} at {{time}}', {
                name:
                  recovery.requestedBy.displayName ??
                  t('Unknown administrator'),
                time: props.formatTime(recovery.createdAt),
              })}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

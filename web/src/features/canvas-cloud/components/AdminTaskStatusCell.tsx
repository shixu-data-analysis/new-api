/* Copyright (C) 2023-2026 QuantumNous; licensed under GNU AGPL v3 or later. */
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { toIntlLocale } from '@/i18n/languages'

import { adminTaskStatusLabels } from '../task-status-labels'
import type { CanvasAdminTaskLog, CanvasAdminTaskStatus } from '../types'

const variants: Record<
  CanvasAdminTaskStatus,
  'outline' | 'info' | 'warning' | 'success' | 'destructive'
> = {
  QUEUED: 'outline',
  GENERATING: 'info',
  DOWNLOAD_RETRYING: 'warning',
  UNKNOWN: 'warning',
  SUCCEEDED: 'success',
  PARTIAL_SUCCESS: 'success',
  CONFIRMED_FAILED: 'destructive',
  NOT_RETRIEVED: 'destructive',
}

type StatusTask = Pick<
  CanvasAdminTaskLog,
  | 'derivedExecutionStatus'
  | 'executionSummary'
  | 'outputSummaries'
  | 'settledPoints'
  | 'outstandingDebtPoints'
>

/** What a finished task did with its points; a partial success also counts its results. */
function useStatusNote(task: StatusTask): string | null {
  const { t, i18n } = useTranslation()
  if (task.executionSummary.resultsIncomplete) {
    return t('Results are incomplete')
  }
  const status = task.derivedExecutionStatus
  if (status === 'CONFIRMED_FAILED' || status === 'NOT_RETRIEVED') {
    return t('Points released to the customer')
  }
  if (status !== 'SUCCEEDED' && status !== 'PARTIAL_SUCCESS') return null
  const number = new Intl.NumberFormat(
    toIntlLocale(i18n.resolvedLanguage || i18n.language)
  )
  const deducted =
    BigInt(task.settledPoints ?? 0) - BigInt(task.outstandingDebtPoints ?? 0)
  // A result can succeed after its points were released: an administrator delivered it free of charge, or the provider
  // answered too late and the customer did not get it.
  const released = task.outputSummaries
    .filter((output) => output.billingStatus.startsWith('RELEASED'))
    .reduce((sum, output) => sum + BigInt(output.quotedPoints), 0n)
  let points = t('Deducted {{points}} points', {
    points: number.format(deducted),
  })
  if (
    status === 'SUCCEEDED' &&
    deducted === 0n &&
    task.outputSummaries.some(
      (output) =>
        output.billingStatus.startsWith('RELEASED') &&
        output.deliveredByAdministrator
    )
  ) {
    return t('Delivered free, points released')
  }
  if (released > 0n) {
    points = t('Deducted {{deducted}}, released {{released}}', {
      deducted: number.format(deducted),
      released: number.format(released),
    })
  }
  if (status === 'SUCCEEDED') return points
  const { succeededResults, failedResults, unknownResults } =
    task.executionSummary
  return [
    t('Succeeded count', { count: succeededResults }),
    failedResults ? t('Failed count', { count: failedResults }) : null,
    unknownResults ? t('Not retrieved count', { count: unknownResults }) : null,
    points,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The status administrators read for a task, with what became of its points. */
export function AdminTaskStatusCell(props: { task: StatusTask }) {
  const { t } = useTranslation()
  const status = props.task.derivedExecutionStatus
  const note = useStatusNote(props.task)
  return (
    <div className='space-y-1'>
      <Badge
        variant={variants[status] ?? 'outline'}
        className='h-auto whitespace-normal'
      >
        {t(adminTaskStatusLabels[status] ?? 'Unknown')}
      </Badge>
      {note ? (
        <div className='text-muted-foreground text-xs'>{note}</div>
      ) : null}
    </div>
  )
}

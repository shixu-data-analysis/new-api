/* Copyright (C) 2023-2026 QuantumNous; licensed under GNU AGPL v3 or later. */
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'

import { BEIJING_TIME_ZONE } from '../agent-earnings-format'
import { resultErrorMessage } from '../customer-task-view'
import { getCanvasTaskCalls } from '../task-call-api'
import { taskErrorCategoryLabels } from '../task-error-categories'
import { upstreamTaskFailed } from '../task-upstream-tasks'
import type { CanvasAdminTaskLog } from '../types'
import { CopyableText } from './CopyableText'

export function ProviderIssue({
  task,
  upstreamId,
}: {
  task: CanvasAdminTaskLog
  upstreamId: string
}) {
  const { t, i18n } = useTranslation()
  const query = useQuery({
    queryKey: ['canvas-cloud', 'task-calls', task.id, 'upstream', upstreamId],
    queryFn: ({ signal }) =>
      getCanvasTaskCalls(
        task.id,
        { upstreamTaskId: upstreamId, page: 1, pageSize: 10 },
        signal
      ),
    staleTime: 30000,
  })
  if (query.isPending) return <span>{t('Loading')}</span>
  if (query.isError) {
    return (
      <div role='alert'>
        {t('Unable to load provider calls')}{' '}
        <button
          type='button'
          className='text-primary underline'
          onClick={() => void query.refetch()}
        >
          {t('Retry')}
        </button>
      </div>
    )
  }
  const calls = query.data.items.filter(
    (call) => call.callType === 'SUBMIT' && call.upstreamTaskId === upstreamId
  )
  if (!calls.length) return <span>{t('No records')}</span>
  // The call itself only keeps a marker that the provider reported an error; its words are on the failed results.
  const upstreamTask = task.upstreamTasks.find(
    (item) => item.upstreamTaskId === upstreamId
  )
  const language = i18n.resolvedLanguage || i18n.language
  const reasons = new Set(
    task.outputSummaries
      .filter(
        (output) => upstreamTask && upstreamTaskFailed(upstreamTask, [output])
      )
      .flatMap(({ error }) => {
        const reason = error?.upstreamReason?.trim()
        if (reason) return [t('Customer task view upstream reason', { reason })]
        const message = resultErrorMessage(error, language)
        const category = error?.code && taskErrorCategoryLabels[error.code]
        return [
          `${t('Error')}：${message.kind === 'key' ? t(message.key) : message.text}`,
          ...(category ? [`${t('Error category')}：${t(category)}`] : []),
        ]
      })
  )
  return (
    <div className='space-y-3'>
      {calls.map((call) => {
        const status = call.finalHttpStatus ?? call.initialHttpStatus
        const time = call.sentAt ?? call.startedAt
        const text = [
          `${t('Upstream model ID')}：${
            call.upstreamModelId ?? task.upstreamModelId
          }`,
          `${t('Task number')}：${upstreamId}`,
          time &&
            `${t('Call time')}：${new Date(time).toLocaleString(
              toIntlLocale(language),
              {
                timeZone: BEIJING_TIME_ZONE,
                hourCycle: 'h23',
              }
            )}${t('(Beijing time)')}`,
          // A failure reported in a successful answer has no status worth reading: 200 beside it only misleads.
          status != null && status >= 400 && `${t('HTTP status')}：${status}`,
          call.upstreamErrorCode && `${t('Code')}：${call.upstreamErrorCode}`,
          ...reasons,
        ]
          .filter(Boolean)
          .join('\n')
        return (
          <div className='min-w-0 space-y-1 text-sm' key={call.localCallId}>
            <div className='flex items-center gap-1 font-medium'>
              {t('Provider calls')}
              <CopyableText
                value={text}
                hideValue
                copyLabel={t('Provider calls')}
              />
            </div>
            <div className='[overflow-wrap:anywhere] whitespace-pre-wrap select-text'>
              {text}
            </div>
          </div>
        )
      })}
    </div>
  )
}

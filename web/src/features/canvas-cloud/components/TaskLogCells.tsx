/* Copyright (C) 2023-2026 QuantumNous; licensed under GNU AGPL v3 or later. */
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatCanvasDateTime } from '../formatters'
import { formatElapsed, taskElapsed } from '../task-elapsed'
import {
  shortUpstreamTaskId,
  shownUpstreamTasks,
  upstreamTaskFailed,
} from '../task-upstream-tasks'
import type { CanvasAdminTaskLog } from '../types'
import { CanvasTooltip } from './CanvasTooltip'
import { CopyableText } from './CopyableText'

/** The accepted time with how long the task took under it; a finished task's results that ended apart add their range. */
export function TaskAcceptedCell({ task }: { task: CanvasAdminTaskLog }) {
  const { t } = useTranslation()
  const elapsed = taskElapsed(
    task.acceptedAt,
    task.completedAt,
    task.outputSummaries
  )
  return (
    <div className='space-y-0.5'>
      <div>{formatCanvasDateTime(task.acceptedAt)}</div>
      {elapsed ? (
        <div className='text-muted-foreground text-xs'>
          {t('Elapsed {{duration}}', {
            duration: formatElapsed(elapsed.totalMs, t),
          })}
        </div>
      ) : null}
      {elapsed?.range ? (
        <div className='text-muted-foreground text-xs break-keep'>
          {t('Fastest {{fastest}}, slowest {{slowest}}', {
            fastest: formatElapsed(elapsed.range.fastestMs, t),
            slowest: formatElapsed(elapsed.range.slowestMs, t),
          })}
        </div>
      ) : null}
    </div>
  )
}

/** Every Provider task ID of the task, one per line; an ID whose result failed is red. */
export function TaskUpstreamIdsCell({
  task,
  expandedId,
  toggle,
}: {
  task: CanvasAdminTaskLog
  expandedId?: string
  toggle: (id: string) => void
}) {
  const { t } = useTranslation()
  const upstreamTasks = shownUpstreamTasks(task)

  return (
    <div className='min-w-0 space-y-1'>
      <div className='flex items-center gap-1'>
        <span className='font-mono break-all whitespace-normal'>
          {task.upstreamModelId}
        </span>
        {task.upstreamModelId && (
          <CopyableText value={task.upstreamModelId} hideValue />
        )}
      </div>
      {!upstreamTasks.length && '—'}
      <ul className='space-y-0.5'>
        {upstreamTasks.map((upstreamTask) => {
          const failed = upstreamTaskFailed(upstreamTask, task.outputSummaries)
          return (
            <li
              key={upstreamTask.upstreamTaskId}
              className='flex flex-wrap items-center gap-x-1'
            >
              <CanvasTooltip content={upstreamTask.upstreamTaskId}>
                <span
                  className={
                    failed
                      ? 'text-destructive font-mono whitespace-nowrap'
                      : 'font-mono whitespace-nowrap'
                  }
                >
                  {shortUpstreamTaskId(upstreamTask.upstreamTaskId)}
                </span>
              </CanvasTooltip>
              <CopyableText value={upstreamTask.upstreamTaskId} hideValue />
              {failed && (
                <button
                  type='button'
                  className='hover:bg-muted rounded-full p-1'
                  aria-expanded={expandedId === upstreamTask.upstreamTaskId}
                  aria-label={`${t('Provider calls')} ${upstreamTask.upstreamTaskId}`}
                  onClick={() => toggle(upstreamTask.upstreamTaskId)}
                >
                  <ChevronDown
                    className={
                      expandedId === upstreamTask.upstreamTaskId
                        ? 'size-4 rotate-180'
                        : 'size-4'
                    }
                  />
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

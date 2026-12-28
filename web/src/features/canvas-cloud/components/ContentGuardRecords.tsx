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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  StaticDataTable,
  type StaticDataTableColumn,
} from '@/components/data-table'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'

import {
  contentGuardQueryKeys,
  getContentGuardBlocks,
  getContentGuardSettings,
  setContentGuardSettings,
  type ContentGuardBlock,
  type ContentGuardSettings,
  type ContentGuardSettingsInput,
} from '../content-guard-api'
import { formatCanvasDateTimeMinutes, formatPercentNumber } from '../formatters'
import { shortTaskId } from '../task-upstream-tasks'
import { useServerTableState } from '../use-server-table-state'
import {
  CANVAS_COLUMN_SIZES,
  canvasStaticColumnWidth,
} from './canvas-table-layout'
import { CanvasRowAction } from './CanvasRowAction'
import { CanvasServerTable } from './CanvasServerTable'
import { ContentGuardComparisonSheet } from './ContentGuardComparisonSheet'
import { ContentGuardSettingsDialog } from './ContentGuardSettingsDialog'
import { TaskRecordDetailsSheet } from './TaskRecordDetailsSheet'

const settingsInput = ({
  enabled,
  rejections,
  similarityPercent,
  windowHours,
  pauseHours,
  message,
}: ContentGuardSettings): ContentGuardSettingsInput => ({
  enabled,
  rejections,
  similarityPercent,
  windowHours,
  pauseHours,
  message,
})

/** Saves the settings and puts Cloud's answer back into the query the rule row reads. */
function useSaveContentGuardSettings() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: setContentGuardSettings,
    onSuccess: (result) => {
      queryClient.setQueryData(contentGuardQueryKeys.settings, result)
      toast.success(t('Settings saved'))
    },
    onError: () =>
      toast.error(t('Unable to save the settings. Please try again.')),
  })
}

function useContentGuardSettings() {
  return useQuery({
    queryKey: contentGuardQueryKeys.settings,
    queryFn: ({ signal }) => getContentGuardSettings(signal),
  })
}

function ContentGuardRuleSummary() {
  const { t } = useTranslation()
  const settings = useContentGuardSettings()
  const current = settings.data
  if (current) {
    return t(
      'After similar content is rejected by content review {{rejections}} times in a row within {{windowHours}} hours, the customer cannot submit it to that model for {{pauseHours}} hours. Similar means text similarity of at least {{similarity}}% and the same reference media.',
      {
        rejections: current.rejections,
        windowHours: current.windowHours,
        pauseHours: current.pauseHours,
        similarity: current.similarityPercent,
      }
    )
  }
  if (settings.isError) return t('Unable to load. Please try again.')
  return t('Loading...')
}

/** Off by default: nothing is paused until it is switched on. */
function ContentGuardRuleSwitch() {
  const { t } = useTranslation()
  const current = useContentGuardSettings().data
  const save = useSaveContentGuardSettings()
  return (
    <Switch
      aria-label={t('Repeated rejection guard')}
      checked={current?.enabled ?? false}
      disabled={!current || save.isPending}
      onCheckedChange={(enabled) =>
        current && save.mutate({ ...settingsInput(current), enabled })
      }
    />
  )
}

function ContentGuardRuleActions() {
  const { t } = useTranslation()
  const current = useContentGuardSettings().data
  const save = useSaveContentGuardSettings()
  const [editing, setEditing] = useState(false)
  return (
    <>
      <CanvasRowAction
        tone='primary'
        disabled={!current}
        aria-label={t('{{name}} settings', {
          name: t('Repeated rejection guard'),
        })}
        onClick={() => setEditing(true)}
      >
        {t('Settings')}
      </CanvasRowAction>
      {editing && current ? (
        <ContentGuardSettingsDialog
          settings={settingsInput(current)}
          saving={save.isPending}
          onSave={(next) =>
            save.mutate(next, { onSuccess: () => setEditing(false) })
          }
          onClose={() => setEditing(false)}
        />
      ) : null}
    </>
  )
}

/** One rule today. Laid out as 客户邮件 › 自动邮件: what it is, when it applies, its switch, its actions. */
type ContentGuardRuleKind = 'repeated-rejection'
const CONTENT_GUARD_RULES: ContentGuardRuleKind[] = ['repeated-rejection']

function ContentGuardRules() {
  const { t } = useTranslation()
  const columns: StaticDataTableColumn<ContentGuardRuleKind>[] = [
    {
      id: 'type',
      header: t('Type'),
      className: canvasStaticColumnWidth.wide,
      cellClassName: 'whitespace-normal font-medium',
      cell: () => t('Repeated rejection guard'),
    },
    {
      id: 'when',
      header: t('When it pauses'),
      className: canvasStaticColumnWidth.detail,
      cellClassName: 'whitespace-normal text-muted-foreground',
      cell: () => <ContentGuardRuleSummary />,
    },
    {
      id: 'status',
      header: t('Enabled'),
      className: canvasStaticColumnWidth.compact,
      cell: () => <ContentGuardRuleSwitch />,
    },
    {
      id: 'actions',
      header: t('Actions'),
      className: canvasStaticColumnWidth.compact,
      cell: () => <ContentGuardRuleActions />,
    },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('Blocking rules')}</CardTitle>
        <CardDescription>
          {t(
            'Submissions that match a rule are paused, and the customer sees the message set for it.'
          )}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <StaticDataTable
          columns={columns}
          data={CONTENT_GUARD_RULES}
          getRowKey={(rule) => rule}
          containerProps={{
            tabIndex: 0,
            role: 'region',
            'aria-label': t('Blocking rules'),
          }}
        />
      </CardContent>
    </Card>
  )
}

/** The lowest one speaks for the block: every rejected task it was compared with is at least that alike. */
function SimilarityText(props: { percents: number[] | null }) {
  const { t, i18n } = useTranslation()
  const { percents } = props
  if (!percents) return t('Text similarity not recorded')
  const lowest = Math.min(...percents)
  const percent = formatPercentNumber(lowest, i18n.language)
  return lowest === Math.max(...percents)
    ? t('Text similarity {{percent}}%', { percent })
    : t('Text similarity at least {{percent}}%', { percent })
}

function useBlockColumns(
  onOpenCustomer: (customerId: string) => void,
  onOpenTask: (taskId: string) => void,
  onCompare: (block: ContentGuardBlock) => void
) {
  const { t } = useTranslation()
  return useMemo<ColumnDef<ContentGuardBlock, unknown>[]>(
    () => [
      {
        id: 'blockedAt',
        accessorKey: 'blockedAt',
        enableSorting: false,
        enableHiding: false,
        header: () => t('Blocked at'),
        cell: ({ row }) => (
          <span className='text-muted-foreground tabular-nums'>
            {formatCanvasDateTimeMinutes(row.original.blockedAt)}
          </span>
        ),
        meta: { label: t('Blocked at') },
      },
      {
        id: 'customer',
        enableSorting: false,
        enableHiding: false,
        header: () => t('Customer'),
        cell: ({ row }) => {
          const { customer } = row.original
          return (
            <div className='min-w-0'>
              <p>
                {customer.username ?? t('Customer')}{' '}
                {customer.newApiUserId ? (
                  <span className='text-muted-foreground text-xs'>
                    ID {customer.newApiUserId}
                  </span>
                ) : null}
              </p>
              {customer.emailMasked ? (
                <p className='text-muted-foreground text-xs'>
                  {customer.emailMasked}
                </p>
              ) : null}
            </div>
          )
        },
        meta: { label: t('Customer') },
      },
      {
        id: 'model',
        enableSorting: false,
        header: () => t('Model'),
        cell: ({ row }) => (
          <div className='min-w-0'>
            <p>{row.original.modelDisplayName}</p>
            <p className='text-muted-foreground font-mono text-xs'>
              {row.original.modelKey}
            </p>
          </div>
        ),
        meta: { label: t('Model') },
      },
      {
        id: 'content',
        enableSorting: false,
        // Truncated at the detail tier so the time, pause end and action columns stay in view.
        size: CANVAS_COLUMN_SIZES.detail,
        header: () => t('Submitted content'),
        cell: ({ row }) => {
          const block = row.original
          const media =
            block.inputAssetCount > 0
              ? t('{{count}} reference media', {
                  count: block.inputAssetCount,
                })
              : t('No reference media')
          return (
            <div className='max-w-60 min-w-0'>
              <p className='truncate' title={block.promptExcerpt}>
                {block.promptExcerpt || '—'}
              </p>
              <p className='text-muted-foreground text-xs whitespace-normal'>
                {media} ·{' '}
                {t('{{count}} rejections in a row', {
                  count: block.rejectedTaskIds.length,
                })}
              </p>
              <p className='text-muted-foreground text-xs whitespace-normal'>
                <SimilarityText percents={block.similarityPercents} />
              </p>
              {/* The rejected tasks that started the pause, newest first; each opens its task details. */}
              <p className='flex flex-wrap gap-x-2 text-xs'>
                {block.rejectedTaskIds.map((taskId) => (
                  <button
                    key={taskId}
                    type='button'
                    className='text-primary font-mono hover:underline'
                    aria-label={t('Open task {{id}}', { id: taskId })}
                    onClick={() => onOpenTask(taskId)}
                  >
                    {shortTaskId(taskId)}
                  </button>
                ))}
              </p>
            </div>
          )
        },
        meta: { label: t('Submitted content') },
      },
      {
        id: 'pausedUntil',
        accessorKey: 'pausedUntil',
        enableSorting: false,
        header: () => t('Paused until'),
        cell: ({ row }) => (
          <span className='tabular-nums'>
            {formatCanvasDateTimeMinutes(row.original.pausedUntil)}
          </span>
        ),
        meta: { label: t('Paused until') },
      },
      {
        id: 'actions',
        enableHiding: false,
        enableSorting: false,
        size: CANVAS_COLUMN_SIZES.wide,
        header: () => t('Actions'),
        cell: ({ row }) => (
          <div className='flex flex-wrap gap-2'>
            {row.original.similarityPercents ? (
              <CanvasRowAction onClick={() => onCompare(row.original)}>
                {t('View comparison')}
              </CanvasRowAction>
            ) : null}
            <CanvasRowAction
              onClick={() => onOpenCustomer(row.original.customer.id)}
            >
              {t('Customer details')}
            </CanvasRowAction>
          </div>
        ),
        meta: { label: t('Actions') },
      },
    ],
    [onCompare, onOpenCustomer, onOpenTask, t]
  )
}

/** Every submission the guard refused, newest first; the first refusal of each pause also raised the alert. */
function ContentGuardBlocks(props: {
  onOpenCustomer: (customerId: string) => void
}) {
  const { t } = useTranslation()
  const table = useServerTableState<'blockedAt'>('blockedAt')
  const query = { page: table.query.page, pageSize: table.query.pageSize }
  const blocks = useQuery({
    queryKey: [...contentGuardQueryKeys.blocks, query],
    queryFn: ({ signal }) => getContentGuardBlocks(query, signal),
  })
  const [taskId, setTaskId] = useState<string>()
  const [compared, setCompared] = useState<ContentGuardBlock>()
  const columns = useBlockColumns(props.onOpenCustomer, setTaskId, setCompared)
  return (
    <>
      <CanvasServerTable
        data={blocks.data?.items ?? []}
        columns={columns}
        total={blocks.data?.total ?? 0}
        state={table}
        loading={blocks.isPending || blocks.isFetching}
        error={blocks.isError}
        onRetry={() => void blocks.refetch()}
        emptyTitle={t('No submissions blocked yet')}
        getRowId={(row) => row.id}
      />
      <TaskRecordDetailsSheet
        taskId={taskId}
        onClose={() => setTaskId(undefined)}
      />
      <ContentGuardComparisonSheet
        block={compared}
        onClose={() => setCompared(undefined)}
      />
    </>
  )
}

// CONTENT-GUARD-001: 客户管理 › 内容拦截. The rule with its switch and settings, then every submission it refused.
export function ContentGuardRecords(props: {
  onOpenCustomer: (customerId: string) => void
}) {
  return (
    <div className='space-y-4'>
      <ContentGuardRules />
      <ContentGuardBlocks onOpenCustomer={props.onOpenCustomer} />
    </div>
  )
}

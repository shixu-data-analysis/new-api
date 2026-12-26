/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTableRow, DataTableColumnHeader } from '@/components/data-table'
import { DataTableColumnFilterField } from '@/components/data-table/toolbar/column-filter-panel'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import { TableCell, TableRow } from '@/components/ui/table'
import { useDebounce } from '@/hooks'
import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

import { getCanvasAdminTaskLogs, getCanvasTaskLogOptions } from '../api'
import { isCanvasDateRangeValid } from '../date-range'
import { formatCanvasDateTime } from '../formatters'
import { taskErrorCategoryLabels } from '../task-error-categories'
import { billingLabels, executionLabels } from '../task-status-labels'
import { upstreamTaskFailed, shortUpstreamTaskId } from '../task-upstream-tasks'
import type {
  CanvasAdminTaskFailureReason,
  CanvasAdminTaskLog,
  CanvasAdminTaskLogQuery,
  CanvasAdminTaskUpstreamFilter,
} from '../types'
import { useServerTableState } from '../use-server-table-state'
import { ActiveFilterTags } from './ActiveFilterTags'
import { CANVAS_COLUMN_SIZES } from './canvas-table-layout'
import { CanvasDateRangeFilter } from './CanvasDateRangeFilter'
import { CanvasLocalizedSelectValue } from './CanvasLocalizedSelectValue'
import { CanvasServerTable } from './CanvasServerTable'
import { CanvasStatusBadge } from './CanvasStatusBadge'
import { CopyableText } from './CopyableText'
import { ProviderIssue } from './ProviderIssue'
import { TableRowPanel } from './TableRowPanel'
import { TaskAcceptedCell, TaskUpstreamIdsCell } from './TaskLogCells'
import { TaskRecordDetailsSheet } from './TaskRecordDetailsSheet'

const executionStatuses = [
  'ACCEPTED',
  'PROCESSING',
  'SUCCEEDED',
  'PARTIAL_SUCCESS',
  'CONFIRMED_FAILED',
  'UNKNOWN',
] as const
const settlementProgresses = ['PENDING', 'PROCESSING', 'COMPLETED'] as const
const billingStatuses = [
  'FROZEN',
  'SETTLED',
  'RELEASED_FAILED',
  'RELEASED_TIMEOUT',
] as const
const route = getRouteApi('/_authenticated/canvas-cloud/$section')
const failureReasons: CanvasAdminTaskFailureReason[] = [
  'PROVIDER_OUTPUT_TOO_LARGE',
  'RETRY_EXHAUSTED',
  'PROVIDER_OUTPUT_MISSING',
]
// The two reasons that are error codes read their label from the shared table; RETRY_EXHAUSTED groups several codes.
const failureReasonLabels: Record<CanvasAdminTaskFailureReason, string> = {
  PROVIDER_OUTPUT_TOO_LARGE: taskErrorCategoryLabels.PROVIDER_OUTPUT_TOO_LARGE,
  RETRY_EXHAUSTED: 'Failed after repeated result fetches',
  PROVIDER_OUTPUT_MISSING: taskErrorCategoryLabels.PROVIDER_OUTPUT_MISSING,
}
const upstreamTaskLabels: Record<
  CanvasAdminTaskUpstreamFilter | 'specific',
  string
> = {
  present: 'Present (can be queried)',
  absent: 'Absent (cannot be queried)',
  specific: 'Specific ID',
}
// A filter control that holds a value stands out, so a filter carried in from another page is easy to see.
const activeControl = (active: boolean) =>
  cn('w-full', active && 'border-primary ring-primary/30 ring-1')
// Seven columns fit a 1280 px screen (1366 px in English) only below the usual widths for names and numbers: these
// columns take the narrower steps and wrap, else the points move out of view.
const wrappedColumns = new Set([
  'acceptedAt',
  'customer',
  'taskModel',
  'derivedExecutionStatus',
])
const settlementLabels: Record<string, string> = {
  PENDING: 'Pending',
  PROCESSING: 'Settlement in progress',
  COMPLETED: 'Settlement complete',
}

function executionSummary(
  summary: CanvasAdminTaskLog['executionSummary'],
  t: (key: string, values?: Record<string, number>) => string
) {
  const parts = [
    summary.acceptedResults
      ? t('Accepted count', { count: summary.acceptedResults })
      : null,
    summary.processingResults
      ? t('Processing count', { count: summary.processingResults })
      : null,
    summary.succeededResults
      ? t('Succeeded count', { count: summary.succeededResults })
      : null,
    summary.failedResults
      ? t('Failed count', { count: summary.failedResults })
      : null,
    summary.unknownResults
      ? t('Pending confirmation count', { count: summary.unknownResults })
      : null,
  ].filter((part): part is string => Boolean(part))
  if (summary.resultsIncomplete) parts.push(t('Results are incomplete'))
  return parts.join(' · ')
}

function settlementSummary(
  row: CanvasAdminTaskLog,
  t: (key: string) => string
) {
  const progress = t(settlementLabels[row.settlementProgress] ?? 'Pending')
  if (row.customerBillingStatus === 'SETTLED') {
    if (
      row.settlementProgress === 'COMPLETED' &&
      (row.executionSummary.expectedResults ??
        row.executionSummary.recordedResults) <= 1
    ) {
      return null
    }
    return progress
  }
  const billing = t(billingLabels[row.customerBillingStatus] ?? 'Unknown')
  if (
    row.customerBillingStatus === 'FROZEN' &&
    row.settlementProgress === 'PROCESSING'
  ) {
    return `${billing} · ${progress}`
  }
  return billing
}

export function AdminTaskLogs() {
  const { t, i18n } = useTranslation()
  const state =
    useServerTableState<CanvasAdminTaskLogQuery['sortBy']>('acceptedAt')
  const setPagination = state.setPagination
  const listScrollY = useRef(0)
  const taskTrigger = useRef<HTMLButtonElement | null>(null)
  const [selection, setMessage] = useState<{ task: string; id: string }>()
  const [provider, setProvider] = useState('')
  const [channel, setChannel] = useState('')
  const [selectedTaskId, setSelectedTaskId] = useState<string>()
  const [taskId, setTaskId] = useState('')
  const [customer, setCustomer] = useState('')
  const [settlementProgress, setSettlementProgress] = useState('')
  const [specificUpstreamTask, setSpecificUpstreamTask] = useState(false)
  const [upstreamTaskId, setUpstreamTaskId] = useState('')
  const [billingStatus, setBillingStatus] = useState('')
  // Filters other pages carry in live in the address; editing them keeps the address in step.
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const derivedExecutionStatus = search.derivedExecutionStatus ?? ''
  const upstreamTask = search.upstreamTask
  const frozenResultsOnly = search.frozenResultsOnly === true
  const credentialGroupId = search.credentialGroupId ?? ''
  const failureReason = search.failureReason
  const unrecognizedStatus = search.unrecognizedStatus
  const platformIssue = search.platformIssue
  const model = search.modelKey ?? ''
  const executionOrigin = search.executionOrigin
  const outcome = search.outcome
  const from = useMemo(
    () => (search.from ? new Date(search.from) : undefined),
    [search.from]
  )
  const to = useMemo(
    () => (search.to ? new Date(search.to) : undefined),
    [search.to]
  )
  const setSearch = (values: Partial<typeof search>) =>
    void navigate({
      search: (previous) => ({ ...previous, ...values }),
      replace: true,
    })
  const setDerivedExecutionStatus = (value: string) =>
    setSearch({
      derivedExecutionStatus: (value ||
        undefined) as typeof search.derivedExecutionStatus,
    })
  const setFrom = (value: Date | undefined) =>
    setSearch({ from: value?.toISOString() })
  const setTo = (value: Date | undefined) =>
    setSearch({ to: value?.toISOString() })
  const setModel = (value: string) =>
    setSearch({ modelKey: value || undefined })
  const upstreamMode = upstreamTask ?? (specificUpstreamTask ? 'specific' : '')
  const debouncedTaskId = useDebounce(taskId.trim(), 300)
  const providerName = useDebounce(provider.trim(), 300)
  const channelCode = useDebounce(channel.trim(), 300)
  const debouncedCustomer = useDebounce(customer.trim(), 300)
  const debouncedUpstreamTaskId = useDebounce(upstreamTaskId.trim(), 300)
  const valid = isCanvasDateRangeValid(from, to)
  const options = useQuery({
    queryKey: ['canvas-cloud', 'task-log-options'],
    queryFn: ({ signal }) => getCanvasTaskLogOptions(signal),
  })

  useEffect(() => {
    setPagination((value) =>
      value.pageIndex === 0 ? value : { ...value, pageIndex: 0 }
    )
  }, [
    billingStatus,
    credentialGroupId,
    providerName,
    channelCode,
    debouncedCustomer,
    debouncedTaskId,
    debouncedUpstreamTaskId,
    derivedExecutionStatus,
    failureReason,
    unrecognizedStatus,
    platformIssue,
    from,
    frozenResultsOnly,
    model,
    executionOrigin,
    outcome,
    settlementProgress,
    setPagination,
    to,
    upstreamTask,
  ])

  const query = useQuery({
    queryKey: [
      'canvas-cloud',
      'admin-task-logs',
      state.query,
      debouncedTaskId,
      providerName,
      channelCode,
      debouncedCustomer,
      model,
      executionOrigin,
      outcome,
      derivedExecutionStatus,
      settlementProgress,
      upstreamTask,
      frozenResultsOnly,
      specificUpstreamTask ? debouncedUpstreamTaskId : '',
      credentialGroupId,
      failureReason,
      unrecognizedStatus,
      platformIssue,
      billingStatus,
      from?.toISOString(),
      to?.toISOString(),
    ],
    queryFn: ({ signal }) =>
      getCanvasAdminTaskLogs(
        {
          page: state.query.page,
          pageSize: state.query.pageSize,
          sortBy: state.query.sortBy,
          sortOrder: state.query.sortOrder,
          ...(debouncedTaskId ? { taskId: debouncedTaskId } : {}),
          ...(providerName ? { providerName } : {}),
          ...(channelCode ? { channelCode } : {}),
          ...(debouncedCustomer ? { customer: debouncedCustomer } : {}),
          ...(model ? { modelKey: model } : {}),
          ...(executionOrigin ? { executionOrigin } : {}),
          ...(outcome ? { outcome } : {}),
          ...(derivedExecutionStatus ? { derivedExecutionStatus } : {}),
          ...(settlementProgress ? { settlementProgress } : {}),
          ...(upstreamTask ? { upstreamTask } : {}),
          ...(frozenResultsOnly ? { frozenResultsOnly } : {}),
          ...(specificUpstreamTask && debouncedUpstreamTaskId
            ? { upstreamTaskId: debouncedUpstreamTaskId }
            : {}),
          ...(credentialGroupId ? { credentialGroupId } : {}),
          ...(failureReason ? { failureReason } : {}),
          ...(unrecognizedStatus ? { unrecognizedStatus } : {}),
          ...(platformIssue ? { platformIssue } : {}),
          ...(billingStatus ? { billingStatus } : {}),
          ...(from ? { from: from.toISOString() } : {}),
          ...(to ? { to: to.toISOString() } : {}),
        },
        signal
      ),
    placeholderData: (previous) => previous,
    enabled: valid,
  })
  const closeTaskDetails = () => {
    setSelectedTaskId(undefined)
    requestAnimationFrame(() => {
      window.scrollTo({ top: listScrollY.current })
      taskTrigger.current?.focus()
    })
  }
  const selected =
    selection && query.data?.items.find((task) => task.id === selection.task)
  const message = selected?.upstreamTasks.some(
    (call) =>
      call.upstreamTaskId === selection?.id &&
      upstreamTaskFailed(call, selected.outputSummaries)
  )
    ? selection
    : undefined
  const columns = useMemo<ColumnDef<CanvasAdminTaskLog, unknown>[]>(
    () => [
      {
        size: CANVAS_COLUMN_SIZES.standard,
        id: 'acceptedAt',
        accessorKey: 'acceptedAt',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('Accepted at')} />
        ),
        meta: { label: t('Accepted at') },
        cell: ({ row }) => <TaskAcceptedCell task={row.original} />,
      },
      {
        size: CANVAS_COLUMN_SIZES.wide,
        id: 'completedAt',
        accessorKey: 'completedAt',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title={t('Completed at')} />
        ),
        meta: { label: t('Completed at') },
        cell: ({ row }) => formatCanvasDateTime(row.original.completedAt),
      },
      {
        size: CANVAS_COLUMN_SIZES.compact,
        id: 'taskId',
        accessorKey: 'id',
        enableHiding: false,
        header: t('Task'),
        cell: ({ row }) => (
          <div className='flex min-w-0 items-center gap-1'>
            <button
              aria-label={row.original.id}
              title={row.original.id}
              ref={(node) => {
                if (node && row.original.id === selectedTaskId) {
                  taskTrigger.current = node
                }
              }}
              type='button'
              className='text-primary min-w-0 text-start break-all underline underline-offset-4 focus-visible:ring-2'
              onClick={(event) => {
                taskTrigger.current = event.currentTarget
                listScrollY.current = window.scrollY
                setSelectedTaskId(row.original.id)
              }}
            >
              {shortUpstreamTaskId(row.original.id)}
            </button>
            <CopyableText value={row.original.id} hideValue />
          </div>
        ),
      },
      {
        size: CANVAS_COLUMN_SIZES.compact,
        id: 'customer',
        accessorKey: 'customerName',
        header: t('Customer'),
        cell: ({ row }) =>
          row.original.customerName ? (
            <a
              href={`/canvas-cloud/customers?customerId=${encodeURIComponent(row.original.customerId)}`}
              className='text-primary wrap-anywhere underline underline-offset-4'
            >
              {row.original.customerName}
            </a>
          ) : (
            <span className='text-muted-foreground'>
              {t('Unknown customer')}
            </span>
          ),
      },
      {
        size: CANVAS_COLUMN_SIZES.standard,
        id: 'taskModel',
        header: [t('API provider'), t('Model')].join(' / '),
        cell: ({ row: { original: task } }) => (
          <div className='space-y-1'>
            <div className='flex flex-wrap items-center gap-x-2'>
              {task.providerName}
              <a
                className='text-primary text-sm underline underline-offset-4'
                target='_blank'
                rel='noopener'
                aria-label={t('Edit Channel configuration · {{id}}', {
                  id: task.channelCode,
                  interpolation: { escapeValue: false },
                })}
                href={`/canvas-cloud/model-management?tab=channels&editChannel=${encodeURIComponent(
                  task.channelCode
                )}`}
              >
                {t('Edit Channel configuration')}
              </a>
            </div>
            <div className='flex flex-wrap items-center gap-x-2'>
              <span className='text-muted-foreground'>
                {task.displayNameSnapshot}
              </span>
              <a
                className='text-primary text-sm whitespace-nowrap underline underline-offset-4'
                target='_blank'
                rel='noopener'
                aria-label={`${t('Edit model')} ${task.displayNameSnapshot}`}
                href={`/canvas-cloud/model-management?editModel=${encodeURIComponent(
                  task.modelKey
                )}`}
              >
                {t('Edit model')}
              </a>
            </div>
          </div>
        ),
      },
      {
        size: CANVAS_COLUMN_SIZES.standard,
        id: 'upstreamTasks',
        header: [t('Upstream model ID'), t('Upstream task ID')].join(' / '),
        cell: ({ row }) => (
          <TaskUpstreamIdsCell
            task={row.original}
            expandedId={message?.task === row.id ? message.id : undefined}
            toggle={(id) =>
              setMessage((active) =>
                active?.task === row.id && active.id === id
                  ? undefined
                  : { task: row.id, id }
              )
            }
          />
        ),
      },
      {
        size: CANVAS_COLUMN_SIZES.compact,
        id: 'derivedExecutionStatus',
        accessorKey: 'derivedExecutionStatus',
        header: t('Execution status'),
        cell: ({ row }) => (
          <div className='space-y-1'>
            <div className='[&>[data-slot=badge]]:h-auto [&>[data-slot=badge]]:whitespace-normal'>
              {/* Colored as in the customer task table: success, failure and pending confirmation read at a glance. */}
              <CanvasStatusBadge
                label={t(
                  executionLabels[row.original.derivedExecutionStatus] ??
                    'Unknown'
                )}
                status={row.original.derivedExecutionStatus}
              />
            </div>
            {executionSummary(row.original.executionSummary, t) ? (
              <div className='text-muted-foreground text-xs'>
                {executionSummary(row.original.executionSummary, t)}
              </div>
            ) : null}
          </div>
        ),
      },
      {
        size: CANVAS_COLUMN_SIZES.compact,
        id: 'settledPoints',
        accessorKey: 'settledPoints',
        meta: { label: t('Settled points'), align: 'end' },
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title={t('Settled points')}
            className='justify-end [&>button]:justify-end'
          />
        ),
        cell: ({ row }) => (
          <div className='text-right tabular-nums'>
            {row.original.settledPoints === null
              ? '—'
              : new Intl.NumberFormat(
                  toIntlLocale(i18n.resolvedLanguage || i18n.language)
                ).format(BigInt(row.original.settledPoints))}
            {settlementSummary(row.original, t) ? (
              <div className='text-muted-foreground text-xs'>
                {settlementSummary(row.original, t)}
              </div>
            ) : null}
            {row.original.outstandingDebtPoints &&
            BigInt(row.original.outstandingDebtPoints) > 0n ? (
              <div className='text-destructive text-xs'>
                {t('{{label}}: ', { label: t('Outstanding debt') })}
                {new Intl.NumberFormat(
                  toIntlLocale(i18n.resolvedLanguage || i18n.language)
                ).format(BigInt(row.original.outstandingDebtPoints))}
              </div>
            ) : null}
          </div>
        ),
      },
    ],
    [i18n.language, i18n.resolvedLanguage, selectedTaskId, message, t]
  )
  const groupOptionLabel = (group: { name: string; providerName: string }) =>
    t('{{provider}} · {{group}}', {
      provider: group.providerName,
      group: group.name,
    })
  const selectedGroup = options.data?.credentialGroups.find(
    (group) => group.id === credentialGroupId
  )
  // A group carried in by ID shows its name once the options have loaded, never the bare ID.
  let credentialGroupLabel: string | undefined
  if (credentialGroupId) {
    if (selectedGroup) credentialGroupLabel = groupOptionLabel(selectedGroup)
    else if (options.isPending) credentialGroupLabel = t('Loading')
    else credentialGroupLabel = t('Unknown API Key group')
  }
  const modelLabel = options.data?.models.find(
    (option) => option.modelKey === model
  )?.displayName
  const tag = (field: string, value: string) =>
    t('{{field}}: {{value}}', { field, value })
  const tags = [
    provider && {
      key: 'provider',
      label: tag(t('API provider'), provider),
      remove: () => setProvider(''),
    },
    channel && {
      key: 'channel',
      label: tag(t('Channel configuration'), channel),
      remove: () => setChannel(''),
    },
    taskId && {
      key: 'taskId',
      label: tag(t('Task number'), taskId),
      remove: () => setTaskId(''),
    },
    customer && {
      key: 'customer',
      label: tag(t('Customer'), customer),
      remove: () => setCustomer(''),
    },
    model && {
      key: 'model',
      label: tag(t('Model'), modelLabel ?? t('Loading')),
      remove: () => setModel(''),
    },
    executionOrigin && {
      key: 'executionOrigin',
      label: tag(
        t('Execution source'),
        t(executionOrigin === 'REAL' ? 'Real calls' : 'Mock calls')
      ),
      remove: () => setSearch({ executionOrigin: undefined }),
    },
    outcome && {
      key: 'outcome',
      label: t('Has failed or pending results'),
      remove: () => setSearch({ outcome: undefined }),
    },
    derivedExecutionStatus && {
      key: 'derivedExecutionStatus',
      label: tag(
        t('Execution status'),
        t(executionLabels[derivedExecutionStatus] ?? 'Unknown')
      ),
      remove: () => setDerivedExecutionStatus(''),
    },
    settlementProgress && {
      key: 'settlementProgress',
      label: tag(
        t('Settlement progress'),
        t(settlementLabels[settlementProgress] ?? 'Unknown')
      ),
      remove: () => setSettlementProgress(''),
    },
    from && {
      key: 'from',
      label: tag(t('Start time'), formatCanvasDateTime(from.toISOString())),
      remove: () => setFrom(undefined),
    },
    to && {
      key: 'to',
      label: tag(t('End time'), formatCanvasDateTime(to.toISOString())),
      remove: () => setTo(undefined),
    },
    upstreamMode && {
      key: 'upstreamTask',
      label: tag(
        t('Upstream task ID'),
        upstreamMode === 'specific' && upstreamTaskId
          ? upstreamTaskId
          : t(upstreamTaskLabels[upstreamMode])
      ),
      remove: () => {
        setSpecificUpstreamTask(false)
        setUpstreamTaskId('')
        setSearch({ upstreamTask: undefined })
      },
    },
    frozenResultsOnly && {
      key: 'frozenResultsOnly',
      label: tag(t('Result points'), t('Still frozen only')),
      remove: () => setSearch({ frozenResultsOnly: undefined }),
    },
    billingStatus && {
      key: 'billingStatus',
      label: tag(
        t('Raw billing status'),
        t(billingLabels[billingStatus] ?? 'Unknown')
      ),
      remove: () => setBillingStatus(''),
    },
    credentialGroupId && {
      key: 'credentialGroupId',
      label: tag(t('API Key group'), credentialGroupLabel ?? ''),
      remove: () => setSearch({ credentialGroupId: undefined }),
    },
    failureReason && {
      key: 'failureReason',
      label: tag(t('Failure reason'), t(failureReasonLabels[failureReason])),
      remove: () => setSearch({ failureReason: undefined }),
    },
    unrecognizedStatus && {
      key: 'unrecognizedStatus',
      label: t('Received an unrecognized provider status'),
      remove: () => setSearch({ unrecognizedStatus: undefined }),
    },
    platformIssue && {
      key: 'platformIssue',
      label: t('Waiting to retry after a platform error'),
      remove: () => setSearch({ platformIssue: undefined }),
    },
  ].filter((item): item is { key: string; label: string; remove: () => void } =>
    Boolean(item)
  )
  const filters = (
    <>
      <DataTableColumnFilterField label={t('Task number')}>
        <Input
          aria-label={t('Task number')}
          value={taskId}
          placeholder={t('Task number')}
          onChange={(event) => setTaskId(event.target.value)}
        />
      </DataTableColumnFilterField>
      <DataTableColumnFilterField label={t('API provider')}>
        <Input
          maxLength={191}
          aria-label={t('API provider')}
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
        />
      </DataTableColumnFilterField>
      <DataTableColumnFilterField label={t('Channel configuration')}>
        <Input
          maxLength={191}
          aria-label={t('Channel configuration')}
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
        />
      </DataTableColumnFilterField>
      <DataTableColumnFilterField label={t('Customer')}>
        <Input
          aria-label={t('Customer')}
          value={customer}
          placeholder={t('Customer')}
          onChange={(event) => setCustomer(event.target.value)}
        />
      </DataTableColumnFilterField>
      <DataTableColumnFilterField label={t('Model')}>
        <Select
          value={model || 'ALL'}
          onValueChange={(value) =>
            setModel(value === 'ALL' ? '' : (value ?? ''))
          }
        >
          <SelectTrigger
            className={activeControl(Boolean(model))}
            aria-label={t('Model')}
          >
            <CanvasLocalizedSelectValue
              value={model}
              displayValue={modelLabel}
              emptyLabelKey='All models'
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='ALL'>{t('All models')}</SelectItem>
            {(options.data?.models ?? []).map((option) => (
              <SelectItem key={option.modelKey} value={option.modelKey}>
                {option.displayName}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </DataTableColumnFilterField>
      <DataTableColumnFilterField label={t('Execution status')}>
        <Select
          value={derivedExecutionStatus || 'ALL'}
          onValueChange={(value) =>
            setDerivedExecutionStatus(value === 'ALL' ? '' : (value ?? ''))
          }
        >
          <SelectTrigger
            className={activeControl(Boolean(derivedExecutionStatus))}
            aria-label={t('Execution status')}
          >
            <CanvasLocalizedSelectValue
              value={derivedExecutionStatus}
              valueLabelKey={executionLabels[derivedExecutionStatus]}
              emptyLabelKey='All execution statuses'
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='ALL'>{t('All execution statuses')}</SelectItem>
            {executionStatuses.map((value) => (
              <SelectItem key={value} value={value}>
                {t(executionLabels[value])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </DataTableColumnFilterField>
      <DataTableColumnFilterField label={t('Settlement progress')}>
        <Select
          value={settlementProgress || 'ALL'}
          onValueChange={(value) =>
            setSettlementProgress(value === 'ALL' ? '' : (value ?? ''))
          }
        >
          <SelectTrigger
            className={activeControl(Boolean(settlementProgress))}
            aria-label={t('Settlement progress')}
          >
            <CanvasLocalizedSelectValue
              value={settlementProgress}
              valueLabelKey={settlementLabels[settlementProgress]}
              emptyLabelKey='All settlement progresses'
            />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='ALL'>
              {t('All settlement progresses')}
            </SelectItem>
            {settlementProgresses.map((value) => (
              <SelectItem key={value} value={value}>
                {t(settlementLabels[value])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </DataTableColumnFilterField>
      <div className='sm:col-span-2'>
        <CanvasDateRangeFilter
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
        />
      </div>
      <div className='sm:col-span-3'>
        <Collapsible
          defaultOpen={Boolean(
            upstreamMode ||
            frozenResultsOnly ||
            credentialGroupId ||
            failureReason ||
            billingStatus
          )}
        >
          <CollapsibleTrigger className='text-primary text-sm underline underline-offset-4'>
            {t('More conditions')}
          </CollapsibleTrigger>
          <CollapsibleContent className='grid gap-3 pt-3 sm:grid-cols-2'>
            <DataTableColumnFilterField label={t('Upstream task ID')}>
              <div className='space-y-2'>
                <Select
                  value={upstreamMode || 'ALL'}
                  onValueChange={(value) => {
                    const next = value === 'ALL' ? '' : (value ?? '')
                    setSpecificUpstreamTask(next === 'specific')
                    if (next !== 'specific') setUpstreamTaskId('')
                    setSearch({
                      upstreamTask:
                        next === 'present' || next === 'absent'
                          ? next
                          : undefined,
                    })
                  }}
                >
                  <SelectTrigger
                    className={activeControl(Boolean(upstreamMode))}
                    aria-label={t('Upstream task ID')}
                  >
                    <CanvasLocalizedSelectValue
                      value={upstreamMode}
                      displayValue={
                        upstreamMode
                          ? t(upstreamTaskLabels[upstreamMode])
                          : undefined
                      }
                      emptyLabelKey='All'
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='ALL'>{t('All')}</SelectItem>
                    {(['present', 'absent', 'specific'] as const).map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {t(upstreamTaskLabels[value])}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
                {specificUpstreamTask ? (
                  <Input
                    aria-label={t('Specific ID')}
                    value={upstreamTaskId}
                    placeholder={t('Upstream task ID')}
                    onChange={(event) => setUpstreamTaskId(event.target.value)}
                  />
                ) : null}
              </div>
            </DataTableColumnFilterField>
            <DataTableColumnFilterField label={t('Result points')}>
              <Select
                value={frozenResultsOnly ? 'FROZEN' : 'ALL'}
                onValueChange={(value) =>
                  setSearch({
                    frozenResultsOnly: value === 'FROZEN' ? true : undefined,
                  })
                }
              >
                <SelectTrigger
                  className={activeControl(frozenResultsOnly)}
                  aria-label={t('Result points')}
                >
                  <CanvasLocalizedSelectValue
                    value={frozenResultsOnly ? 'FROZEN' : ''}
                    displayValue={
                      frozenResultsOnly ? t('Still frozen only') : undefined
                    }
                    emptyLabelKey='All'
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='ALL'>{t('All')}</SelectItem>
                  <SelectItem value='FROZEN'>
                    {t('Still frozen only')}
                  </SelectItem>
                </SelectContent>
              </Select>
            </DataTableColumnFilterField>
            <DataTableColumnFilterField label={t('Raw billing status')}>
              <Select
                value={billingStatus || 'ALL'}
                onValueChange={(value) =>
                  setBillingStatus(value === 'ALL' ? '' : (value ?? ''))
                }
              >
                <SelectTrigger
                  className={activeControl(Boolean(billingStatus))}
                  aria-label={t('Raw billing status')}
                >
                  <CanvasLocalizedSelectValue
                    value={billingStatus}
                    valueLabelKey={billingLabels[billingStatus]}
                    emptyLabelKey='All billing statuses'
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='ALL'>
                    {t('All billing statuses')}
                  </SelectItem>
                  {billingStatuses.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(billingLabels[value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </DataTableColumnFilterField>
            <DataTableColumnFilterField label={t('API Key group')}>
              <Select
                value={credentialGroupId || 'ALL'}
                onValueChange={(value) =>
                  setSearch({
                    credentialGroupId:
                      value === 'ALL' ? undefined : (value ?? undefined),
                  })
                }
              >
                <SelectTrigger
                  className={activeControl(Boolean(credentialGroupId))}
                  aria-label={t('API Key group')}
                >
                  <CanvasLocalizedSelectValue
                    value={credentialGroupId}
                    displayValue={credentialGroupLabel}
                    emptyLabelKey='All API Key groups'
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='ALL'>{t('All API Key groups')}</SelectItem>
                  {(options.data?.credentialGroups ?? []).map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {groupOptionLabel(group)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </DataTableColumnFilterField>
            <DataTableColumnFilterField label={t('Failure reason')}>
              <Select
                value={failureReason ?? 'ALL'}
                onValueChange={(value) =>
                  setSearch({
                    failureReason:
                      value === 'ALL'
                        ? undefined
                        : (value as CanvasAdminTaskFailureReason),
                  })
                }
              >
                <SelectTrigger
                  className={activeControl(Boolean(failureReason))}
                  aria-label={t('Failure reason')}
                >
                  <CanvasLocalizedSelectValue
                    value={failureReason}
                    displayValue={
                      failureReason
                        ? t(failureReasonLabels[failureReason])
                        : undefined
                    }
                    emptyLabelKey='All failure reasons'
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='ALL'>
                    {t('All failure reasons')}
                  </SelectItem>
                  {failureReasons.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(failureReasonLabels[value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </DataTableColumnFilterField>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </>
  )
  return (
    <>
      <CanvasServerTable
        data={query.data?.items ?? []}
        columns={columns}
        total={query.data?.total ?? 0}
        state={state}
        loading={query.isPending || query.isFetching}
        error={query.isError}
        errorTitle={t('Unable to load task records')}
        onRetry={() => void query.refetch()}
        emptyTitle={t('No task records')}
        filteredEmptyTitle={t('No matching results')}
        additionalFilters={filters}
        filterTags={<ActiveFilterTags tags={tags} />}
        initialColumnVisibility={{ completedAt: false }}
        hasActiveFilters={tags.length > 0}
        activeFilterCount={tags.length}
        onResetFilters={() => {
          setTaskId('')
          setProvider('')
          setChannel('')
          setCustomer('')
          setSettlementProgress('')
          setSpecificUpstreamTask(false)
          setUpstreamTaskId('')
          setBillingStatus('')
          setSearch({
            modelKey: undefined,
            executionOrigin: undefined,
            outcome: undefined,
            to: undefined,
            derivedExecutionStatus: undefined,
            upstreamTask: undefined,
            frozenResultsOnly: undefined,
            credentialGroupId: undefined,
            failureReason: undefined,
            unrecognizedStatus: undefined,
            platformIssue: undefined,
            from: undefined,
          })
        }}
        getRowId={(row) => row.id}
        renderRow={(row, getColumnClassName) => (
          <Fragment key={row.id}>
            <DataTableRow
              row={row}
              getColumnClassName={getColumnClassName}
              cellRenderColumns={columns}
            />
            {message?.task === row.id &&
              row
                .getVisibleCells()
                .some((c) => c.column.id === 'upstreamTasks') && (
                <TableRow>
                  <TableCell
                    colSpan={row.getVisibleCells().length}
                    className='bg-muted/20 p-4'
                  >
                    <TableRowPanel>
                      <ProviderIssue
                        task={row.original}
                        upstreamId={message.id}
                      />
                    </TableRowPanel>
                  </TableCell>
                </TableRow>
              )}
          </Fragment>
        )}
        renderExpandedContent={(row) =>
          message?.task === row.id &&
          row.getVisibleCells().some((c) => c.column.id === 'upstreamTasks') ? (
            <ProviderIssue task={row.original} upstreamId={message.id} />
          ) : null
        }
        getColumnClassName={(columnId, kind) => {
          if (columnId === 'settledPoints') {
            return kind === 'cell'
              ? 'text-right whitespace-normal'
              : 'text-right'
          }
          // The header of the two upstream numbers wraps too: on one line it is wider than its column.
          if (columnId === 'upstreamTasks') return 'whitespace-normal'
          // Durations, long customer, provider and model names and mixed result counts wrap inside their columns instead of
          // widening them and pushing the points out of view.
          if (kind === 'cell' && wrappedColumns.has(columnId)) {
            return 'whitespace-normal'
          }
          return undefined
        }}
      />
      <TaskRecordDetailsSheet
        taskId={selectedTaskId}
        onClose={closeTaskDetails}
      />
    </>
  )
}

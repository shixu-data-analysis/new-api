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
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'

import {
  getCanvasAdminModelNews,
  modelNewsQueryKeys,
  setCanvasModelNewsSettings,
  setCanvasModelNewsSuppressed,
} from '../api'
import { formatCanvasDateTimeMinutes } from '../formatters'
import { pointsUnitKey } from '../lib/billing-unit-labels'
import { tokenRateKeyName, tokenRateKeyOrder } from '../lib/token-rate-summary'
import { pricingScopeLabel } from '../pricing-scope-label'
import type {
  CanvasAdminModelNewsItem,
  CanvasAdminModelNewsList,
  CanvasModelNewsPrice,
} from '../types'
import { useServerTableState } from '../use-server-table-state'
import { CANVAS_COLUMN_SIZES } from './canvas-table-layout'
import { CanvasServerTable } from './CanvasServerTable'

type Translate = (value: string, options?: Record<string, unknown>) => string

const MODEL_NEWS_KIND_LABELS: Record<CanvasAdminModelNewsItem['kind'], string> =
  {
    NEW_MODEL: 'New model',
    NEW_SPEC: 'New specification',
    PRICE_CHANGE: 'Price change',
  }

// MODEL-NEWS-001 (Cloud docs/plans/model-news-001-spec.zh-CN.md §5): the 模型动态 tab of 系统公告. It lists what Cloud
// recorded in the last 14 days, for every price group, a page at a time (one repricing writes a row per spec and price
// group), and each model's 客户端提示 switch; turning it off keeps the model's news, past and future, from customers
// (test channels and -deal copies). 上新提示 above the table decides whether new models and specs become news at all.
export function AdminModelNews() {
  const { t } = useTranslation()
  const table = useServerTableState<'time'>('time')
  const query = { page: table.query.page, pageSize: table.query.pageSize }
  const news = useQuery({
    queryKey: [...modelNewsQueryKeys.all, query],
    queryFn: ({ signal }) => getCanvasAdminModelNews(query, signal),
  })
  const visibleDays = news.data?.visibleDays ?? 14
  const rows = useMemo(() => news.data?.items ?? [], [news.data])
  const columns = useMemo<ColumnDef<CanvasAdminModelNewsItem, unknown>[]>(
    () => [
      {
        id: 'time',
        enableSorting: false,
        enableHiding: false,
        header: () => t('Time'),
        cell: ({ row }) => (
          <span className='text-muted-foreground tabular-nums'>
            {formatCanvasDateTimeMinutes(row.original.occurredAt)}
          </span>
        ),
        meta: { label: t('Time') },
      },
      {
        id: 'type',
        enableSorting: false,
        header: () => t('Type'),
        cell: ({ row }) => t(MODEL_NEWS_KIND_LABELS[row.original.kind]),
        meta: { label: t('Type') },
      },
      {
        id: 'model',
        enableSorting: false,
        enableHiding: false,
        header: () => t('Model'),
        cell: ({ row }) => (
          <div className='grid min-w-0 gap-0.5 whitespace-normal'>
            <span className='font-medium break-words'>
              {row.original.displayName}
            </span>
            <span className='text-muted-foreground font-mono text-xs break-all'>
              {row.original.modelKey}
            </span>
          </div>
        ),
        meta: { label: t('Model') },
      },
      {
        id: 'specification',
        enableSorting: false,
        header: () => t('Specification'),
        cell: ({ row }) => (
          <span className='whitespace-normal'>
            {row.original.combinationKey === null
              ? '—'
              : pricingScopeLabel(
                  {
                    key: row.original.combinationKey,
                    parameters: row.original.parameters ?? {},
                  },
                  t
                )}
          </span>
        ),
        meta: { label: t('Specification') },
      },
      {
        id: 'price-group',
        enableSorting: false,
        header: () => t('Price group'),
        cell: ({ row }) => (
          <span className='whitespace-normal'>
            {row.original.priceGroupName}
          </span>
        ),
        meta: { label: t('Price group') },
      },
      {
        id: 'price',
        enableSorting: false,
        size: CANVAS_COLUMN_SIZES.detail,
        header: () => t('Price'),
        cell: ({ row }) => <NewsPrice item={row.original} />,
        meta: { label: t('Price') },
      },
      {
        id: 'client-prompt',
        enableSorting: false,
        enableHiding: false,
        size: CANVAS_COLUMN_SIZES.compact,
        header: () => t('Client prompt'),
        cell: ({ row }) => <ClientPromptSwitch item={row.original} />,
        meta: { label: t('Client prompt') },
      },
    ],
    [t]
  )
  return (
    <div className='space-y-3'>
      <p className='text-muted-foreground text-sm'>
        {t(
          'New models, new specifications and price changes recorded in the last {{days}} days, one row per price group and change. Turn off a model’s client prompt to keep its news from customers.',
          { days: visibleDays }
        )}
      </p>
      <AnnounceNewModelsSwitch announced={news.data?.announceNewModels} />
      <CanvasServerTable
        data={rows}
        columns={columns}
        total={news.data?.total ?? 0}
        state={table}
        loading={news.isPending || news.isFetching}
        error={news.isError}
        onRetry={() => void news.refetch()}
        emptyTitle={t('No model news in the last {{days}} days.', {
          days: visibleDays,
        })}
        getRowId={(row) => row.id}
      />
    </div>
  )
}

/**
 * A price change "35 → 30 积分／次" (a Token price one line per changed rate, a unit change both units); a new
 * specification its price when it was detected; nothing for a new model.
 */
function NewsPrice(props: { item: CanvasAdminModelNewsItem }) {
  const { t } = useTranslation()
  const { previousPrice: previous, currentPrice: current } = props.item
  if (!current) {
    return <span className='text-muted-foreground'>—</span>
  }
  if (!previous) {
    return <span className='tabular-nums'>{priceSummary(current, t)}</span>
  }
  const lines = priceChangeLines(previous, current, t)
  return (
    <div className='grid gap-0.5 tabular-nums'>
      {lines.map((line) => (
        <span key={line.key}>
          {line.label ? (
            <span className='text-muted-foreground'>{line.label}: </span>
          ) : null}
          {/* Not struck through: a strike is for limited-time specials, and a price change is no promotion. */}
          <span className='text-muted-foreground'>{line.from}</span>
          {' → '}
          <span className='font-medium'>{line.to}</span>
        </span>
      ))}
    </div>
  )
}

function priceChangeLines(
  previous: CanvasModelNewsPrice,
  current: CanvasModelNewsPrice,
  t: Translate
): Array<{ key: string; label: string; from: string; to: string }> {
  if (
    previous.billingUnit === current.billingUnit &&
    previous.tokenRates &&
    current.tokenRates
  ) {
    const before = previous.tokenRates
    const after = current.tokenRates
    const priced = tokenRateKeyOrder([
      ...Object.keys(before),
      ...Object.keys(after),
    ])
    return priced
      .filter((key) => Number(before[key]) !== Number(after[key]))
      .map((key) => ({
        key,
        label: tokenRateKeyName(key, priced, t),
        from: before[key] ?? '—',
        to: priceAmount(current, after[key] ?? '—', t),
      }))
  }
  return [
    {
      key: 'price',
      label: '',
      from:
        previous.billingUnit === current.billingUnit
          ? (previous.points ?? '—')
          : priceSummary(previous, t),
      to: priceSummary(current, t),
    },
  ]
}

function priceAmount(price: CanvasModelNewsPrice, value: string, t: Translate) {
  return `${value} ${t(pointsUnitKey(price.billingUnit))}`
}

/** A whole price: its points, or every Token rate by category. */
function priceSummary(price: CanvasModelNewsPrice, t: Translate) {
  const rates = price.tokenRates
  if (!rates) return priceAmount(price, price.points ?? '—', t)
  const priced = tokenRateKeyOrder(Object.keys(rates))
  return priceAmount(
    price,
    priced
      .map((key) => `${tokenRateKeyName(key, priced, t)} ${rates[key]}`)
      .join(' · '),
    t
  )
}

/** A saved switch updates every loaded page of the list, so no page shows the value from before. */
function updateLoadedModelNews(
  queryClient: QueryClient,
  update: (list: CanvasAdminModelNewsList) => CanvasAdminModelNewsList
) {
  queryClient.setQueriesData<CanvasAdminModelNewsList>(
    { queryKey: modelNewsQueryKeys.all },
    (list) => list && update(list)
  )
}

/** 上新提示: while off, models and specs listed meanwhile never become news; price changes are recorded either way. */
function AnnounceNewModelsSwitch(props: { announced: boolean | undefined }) {
  const { t } = useTranslation()
  const id = useId()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (announceNewModels: boolean) =>
      setCanvasModelNewsSettings({ announceNewModels }),
    onSuccess: (result) => {
      updateLoadedModelNews(queryClient, (list) => ({
        ...list,
        announceNewModels: result.announceNewModels,
      }))
      toast.success(t('Saved'))
    },
    onError: () => toast.error(t('Unable to save. Please try again.')),
  })
  return (
    <div className='flex items-start gap-2'>
      {/* Unknown while a page loads or after it failed: a placeholder, never an "off" that is not true. */}
      {props.announced === undefined ? (
        <Skeleton className='h-[18.4px] w-8 shrink-0 rounded-full' />
      ) : (
        <Switch
          id={id}
          aria-describedby={`${id}-help`}
          checked={props.announced}
          disabled={save.isPending}
          onCheckedChange={(on) => save.mutate(on)}
        />
      )}
      <div className='grid gap-0.5'>
        <Label htmlFor={id}>{t('New model prompt')}</Label>
        <span id={`${id}-help`} className='text-muted-foreground text-sm'>
          {t(
            'When off, newly listed models and specifications are not recorded as news and never show later. Price changes are recorded either way.'
          )}
        </span>
      </div>
    </div>
  )
}

function ClientPromptSwitch(props: { item: CanvasAdminModelNewsItem }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (suppressed: boolean) =>
      setCanvasModelNewsSuppressed(props.item.modelKey, suppressed),
    onSuccess: (result) => {
      // The switch belongs to the model: every row of the model follows it.
      updateLoadedModelNews(queryClient, (list) => ({
        ...list,
        items: list.items.map((item) =>
          item.modelKey === result.modelKey
            ? { ...item, suppressed: result.suppressed }
            : item
        ),
      }))
      toast.success(t('Saved'))
    },
    onError: () => toast.error(t('Unable to save. Please try again.')),
  })
  return (
    <Switch
      aria-label={t('Client prompt for {{name}} ({{key}})', {
        name: props.item.displayName,
        key: props.item.modelKey,
      })}
      checked={!props.item.suppressed}
      disabled={save.isPending}
      onCheckedChange={(on) => save.mutate(!on)}
    />
  )
}

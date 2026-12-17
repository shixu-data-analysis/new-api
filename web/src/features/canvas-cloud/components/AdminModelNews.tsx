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
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  StaticDataTable,
  type StaticDataTableColumn,
} from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'

import {
  getCanvasAdminModelNews,
  modelNewsQueryKeys,
  setCanvasModelNewsSuppressed,
} from '../api'
import { formatCanvasDateTimeMinutes } from '../formatters'
import { pointsUnitKey } from '../lib/billing-unit-labels'
import { tokenRateKeyName, tokenRateKeyOrder } from '../lib/token-rate-summary'
import type {
  CanvasAdminModelNewsItem,
  CanvasAdminModelNewsList,
  CanvasModelNewsPrice,
} from '../types'
import { canvasStaticColumnWidth } from './canvas-table-layout'

type Translate = (value: string, options?: Record<string, unknown>) => string

// MODEL-NEWS-001 (Cloud docs/plans/model-news-001-spec.zh-CN.md §5): the 模型动态 tab of 系统公告. It lists what Cloud
// recorded in the last 14 days, for every price group, and each model's 客户端提示 switch; turning it off keeps the
// model's news, past and future, from customers (test channels and -deal copies).
export function AdminModelNews() {
  const { t } = useTranslation()
  const news = useQuery({
    queryKey: modelNewsQueryKeys.all,
    queryFn: ({ signal }) => getCanvasAdminModelNews(signal),
  })
  const visibleDays = news.data?.visibleDays ?? 14
  const columns: StaticDataTableColumn<CanvasAdminModelNewsItem>[] = [
    {
      id: 'time',
      header: t('Time'),
      className: canvasStaticColumnWidth.standard,
      cellClassName: 'text-muted-foreground tabular-nums',
      cell: (item) => formatCanvasDateTimeMinutes(item.occurredAt),
    },
    {
      id: 'type',
      header: t('Type'),
      className: canvasStaticColumnWidth.compact,
      cell: (item) =>
        t(item.kind === 'NEW_MODEL' ? 'New model' : 'Price change'),
    },
    {
      id: 'model',
      header: t('Model'),
      className: canvasStaticColumnWidth.wide,
      cellClassName: 'whitespace-normal',
      cell: (item) => (
        <div className='grid gap-0.5'>
          <span className='font-medium break-words'>{item.displayName}</span>
          <span className='text-muted-foreground font-mono text-xs break-all'>
            {item.modelKey}
          </span>
        </div>
      ),
    },
    {
      id: 'specification',
      header: t('Specification'),
      className: canvasStaticColumnWidth.standard,
      cellClassName: 'whitespace-normal',
      cell: (item) => specificationOf(item, t),
    },
    {
      id: 'price-group',
      header: t('Price group'),
      className: canvasStaticColumnWidth.standard,
      cellClassName: 'whitespace-normal',
      cell: (item) => item.priceGroupName,
    },
    {
      id: 'price-change',
      header: t('Price change'),
      className: canvasStaticColumnWidth.detail,
      cellClassName: 'whitespace-normal',
      cell: (item) => <PriceChange item={item} />,
    },
    {
      id: 'client-prompt',
      header: t('Client prompt'),
      className: canvasStaticColumnWidth.compact,
      cell: (item) => <ClientPromptSwitch item={item} />,
    },
  ]
  return (
    <div className='space-y-3'>
      <p className='text-muted-foreground text-sm'>
        {t(
          'New models and price changes of the last {{days}} days, as customers see them in the model news dialog. Turn off a model’s client prompt to keep its news from customers.',
          { days: visibleDays }
        )}
      </p>
      {/* Bounded: Cloud keeps 14 days of news. */}
      <StaticDataTable
        columns={columns}
        data={news.data?.items ?? []}
        getRowKey={(item) => item.id}
        containerProps={{
          tabIndex: 0,
          role: 'region',
          'aria-label': t('Model news'),
        }}
        emptyContent={
          <ModelNewsEmpty
            failed={news.isError}
            loading={news.isPending}
            visibleDays={visibleDays}
            onRetry={() => void news.refetch()}
          />
        }
      />
    </div>
  )
}

/** The table's empty row: loading, a failed load with a retry, or no news in the visible days. */
function ModelNewsEmpty(props: {
  failed: boolean
  loading: boolean
  visibleDays: number
  onRetry: () => void
}) {
  const { t } = useTranslation()
  if (props.failed) {
    return (
      <span className='inline-flex items-center gap-2'>
        {t('Unable to load. Please try again.')}
        <Button size='sm' variant='outline' onClick={props.onRetry}>
          {t('Retry')}
        </Button>
      </span>
    )
  }
  if (props.loading) return t('Loading...')
  return t('No model news in the last {{days}} days.', {
    days: props.visibleDays,
  })
}

function specificationOf(item: CanvasAdminModelNewsItem, t: Translate) {
  if (item.kind === 'NEW_MODEL') return '—'
  if (!item.parameters) return item.combinationKey ?? '—'
  const values = Object.values(item.parameters).map(String)
  return values.length ? values.join(' · ') : t('Default')
}

/** "35 → 30 积分／次"; a Token price one line per changed rate; a unit change both units. */
function PriceChange(props: { item: CanvasAdminModelNewsItem }) {
  const { t } = useTranslation()
  const { previousPrice: previous, currentPrice: current } = props.item
  if (!previous || !current) {
    return <span className='text-muted-foreground'>—</span>
  }
  const lines = priceChangeLines(previous, current, t)
  return (
    <div className='grid gap-0.5 tabular-nums'>
      {lines.map((line) => (
        <span key={line.key}>
          {line.label ? (
            <span className='text-muted-foreground'>{line.label}: </span>
          ) : null}
          <s className='text-muted-foreground'>{line.from}</s>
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
  const amount = (price: CanvasModelNewsPrice, value: string) =>
    `${value} ${t(pointsUnitKey(price.billingUnit))}`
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
        to: amount(current, after[key] ?? '—'),
      }))
  }
  const summary = (price: CanvasModelNewsPrice) => {
    const rates = price.tokenRates
    if (!rates) return amount(price, price.points ?? '—')
    const priced = tokenRateKeyOrder(Object.keys(rates))
    return amount(
      price,
      priced
        .map((key) => `${tokenRateKeyName(key, priced, t)} ${rates[key]}`)
        .join(' · ')
    )
  }
  return [
    {
      key: 'price',
      label: '',
      from:
        previous.billingUnit === current.billingUnit
          ? (previous.points ?? '—')
          : summary(previous),
      to: summary(current),
    },
  ]
}

function ClientPromptSwitch(props: { item: CanvasAdminModelNewsItem }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (suppressed: boolean) =>
      setCanvasModelNewsSuppressed(props.item.modelKey, suppressed),
    onSuccess: (result) => {
      // The switch belongs to the model: every row of the model follows it.
      queryClient.setQueryData<CanvasAdminModelNewsList>(
        modelNewsQueryKeys.all,
        (list) =>
          list && {
            ...list,
            items: list.items.map((item) =>
              item.modelKey === result.modelKey
                ? { ...item, suppressed: result.suppressed }
                : item
            ),
          }
      )
      toast.success(t('Saved'))
    },
    onError: () => toast.error(t('Unable to save. Please try again.')),
  })
  return (
    <Switch
      aria-label={t('Client prompt for {{name}}', {
        name: props.item.displayName,
      })}
      checked={!props.item.suppressed}
      disabled={save.isPending}
      onCheckedChange={(on) => save.mutate(!on)}
    />
  )
}

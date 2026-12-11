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
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type PaginationState,
} from '@tanstack/react-table'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTablePagination, StaticDataTable } from '@/components/data-table'
import {
  DataTableColumnFilterField,
  DataTableColumnFilterPanel,
} from '@/components/data-table/toolbar/column-filter-panel'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import { TableCell, TableRow } from '@/components/ui/table'

import type { CatalogJson } from '../catalog-edit-types'
import { diffCatalogJson } from '../catalog-json-diff'
import {
  catalogPreviousArtifactKey,
  catalogSharedChangeKind,
  catalogSharedHasChange,
  catalogSharedImpact,
  catalogSharedResourceTypes,
  sortCatalogSharedChanges,
  type CatalogModelReview,
  type CatalogSharedChange,
  type CatalogSharedChangeKind,
  type CatalogSharedResourceType,
  catalogPlanStops,
  catalogProfileUnsupported,
} from '../catalog-plan-review'
import type {
  ModelCatalogDecision,
  ModelCatalogDiagnostic,
  ModelCatalogPlan,
} from '../generated/model-catalog-import'
import { canvasStaticColumnWidth } from './canvas-table-layout'
import { CanvasLocalizedSelectValue } from './CanvasLocalizedSelectValue'
import { CanvasRowAction } from './CanvasRowAction'
import {
  catalogChangeBadgeClass,
  catalogListText,
  catalogPlanDiagnosticText,
  catalogResourceTypeLabel,
  catalogSharedChangeLabel,
  catalogDiagnosticDetails,
  catalogDiagnosticKnown,
} from './catalog-plan-labels'
import { CatalogDecisionCell } from './CatalogDecisionCell'
import { CatalogJsonDiff } from './CatalogJsonDiff'
import { TableRowPanel } from './TableRowPanel'

export type CatalogSharedFocus = {
  resourceType: CatalogSharedResourceType
  key: string
  nonce: number
}

type SharedFilters = {
  resourceType: 'ALL' | CatalogSharedResourceType
  change: 'ALL' | 'CHANGED' | CatalogSharedChangeKind
}

const emptySharedFilters: SharedFilters = { resourceType: 'ALL', change: 'ALL' }

function matchesSharedFilters(
  change: CatalogSharedChange,
  filters: SharedFilters,
  decisions: ModelCatalogDecision[] = []
): boolean {
  const kind = catalogSharedChangeKind(change, decisions)
  return (
    (filters.resourceType === 'ALL' ||
      change.resourceType === filters.resourceType) &&
    (filters.change === 'ALL' ||
      (filters.change === 'CHANGED'
        ? catalogSharedHasChange(kind)
        : kind === filters.change))
  )
}

function sharedRowKey(change: { resourceType: string; key: string }): string {
  return `${change.resourceType}:${change.key}`
}

function sharedRowId(change: { resourceType: string; key: string }): string {
  return `catalog-shared-${sharedRowKey(change)}`
}

function ImpactCell(props: {
  change: CatalogSharedChange
  plan: Pick<
    ModelCatalogPlan,
    'changes' | 'models' | 'diagnostics' | 'decisions'
  >
  reviews: CatalogModelReview[]
}) {
  const { t } = useTranslation()
  const impact = catalogSharedImpact(props.change, props.plan, props.reviews)
  if (
    props.change.resourceType === 'PROVIDER' ||
    props.change.resourceType === 'PROVIDER_CHANNEL'
  ) {
    const decided = props.plan.decisions?.some(
      (entry) =>
        entry.resourceType === props.change.resourceType &&
        entry.key === props.change.key
    )
    if (decided) {
      return (
        <CatalogDecisionCell
          resourceType={props.change.resourceType}
          objectKey={props.change.key}
        />
      )
    }
  }
  switch (impact.kind) {
    case 'CONFLICT': {
      const text = impact.diagnostic
        ? catalogPlanDiagnosticText(t, impact.diagnostic, props.plan.models)
        : null
      return (
        <span className='text-destructive'>
          {t('Blocks publication: {{reason}}', {
            reason: text?.remedy ?? t('In conflict'),
          })}
        </span>
      )
    }
    case 'CHANNEL':
      return (
        <div className='space-y-1'>
          {impact.newVersions.length > 0 && (
            <div>
              {t('Causes new versions of {{count}} models: {{names}}', {
                count: impact.newVersions.length,
                names: catalogListText(t, impact.newVersions),
              })}
            </div>
          )}
          {impact.newModels.length > 0 && (
            <div>
              {t('Used by {{names}}', {
                names: catalogListText(t, impact.newModels),
              })}
            </div>
          )}
        </div>
      )
    case 'PROFILE':
      return (
        <span>
          {t('Used by channels {{keys}}', {
            keys: catalogListText(t, impact.channels),
          })}
        </span>
      )
    case 'OPENAPI':
      return (
        <span>
          {t('Used by Profiles {{keys}}', {
            keys: catalogListText(t, impact.profiles),
          })}
        </span>
      )
    default:
      return <span>—</span>
  }
}

function SharedResourceDetail(props: { change: CatalogSharedChange }) {
  const { t } = useTranslation()
  const { change } = props
  const kind = catalogSharedChangeKind(change)
  const diff = useMemo(
    () =>
      diffCatalogJson(
        change.definition?.current ?? null,
        change.definition?.proposed ?? {}
      ),
    [change.definition]
  )
  const previousKey = catalogPreviousArtifactKey(change)
  let summary = t('New, no current version; showing the full text')
  if (kind === 'CONFLICT') {
    summary = t('Published content compared with the Bundle')
  } else if (kind === 'NEW_VERSION' && diff.added + diff.removed > 0) {
    summary = t('Compared with the current version')
  } else if (kind === 'NEW_VERSION') {
    summary = t(
      'Definition is the same as the current version; the change is in fields that are not stored (for example internalOnly)'
    )
  } else if (previousKey) {
    summary = t('Compared with the previous version {{key}}', {
      key: previousKey,
    })
  }
  return (
    <div className='min-w-0 p-2'>
      <CatalogJsonDiff title={t('Definition')} summary={summary} diff={diff} />
    </div>
  )
}

function UnsupportedImportNote(props: { paths: string[] }) {
  const { t } = useTranslation()
  if (!props.paths.length) return null
  return (
    <div className='mt-1'>
      <div>
        {t('Has fields this page does not support; imported as they are')}
      </div>
      <div className='text-muted-foreground font-mono text-xs'>
        {props.paths.join(', ')}
      </div>
    </div>
  )
}

function PlanStopRow(props: {
  diagnostic: ModelCatalogDiagnostic
  plan: Pick<ModelCatalogPlan, 'models'>
  expanded: boolean
  onToggle: () => void
}) {
  const { t } = useTranslation()
  const { diagnostic } = props
  const text = catalogPlanDiagnosticText(t, diagnostic, props.plan.models)
  const { current, incoming } = diagnostic.params
  const diff = useMemo(
    () =>
      current && incoming
        ? diffCatalogJson(current as CatalogJson, incoming as CatalogJson)
        : null,
    [current, incoming]
  )
  return (
    <>
      <TableRow className='align-top [&>td]:whitespace-normal'>
        <TableCell className='align-top'>{t('Bundle')}</TableCell>
        <TableCell className='max-w-0 align-top font-mono text-xs break-all'>
          {diagnostic.code}
        </TableCell>
        <TableCell className='align-top'>
          <Badge className={catalogChangeBadgeClass('CONFLICT')}>
            {catalogSharedChangeLabel(t, 'CONFLICT')}
          </Badge>
        </TableCell>
        <TableCell className='align-top text-sm [overflow-wrap:anywhere]'>
          <div className='text-destructive font-semibold'>
            {t('Blocks publication: {{reason}}', {
              reason:
                text?.message ??
                (catalogDiagnosticKnown(diagnostic.code)
                  ? catalogDiagnosticDetails(diagnostic, t)
                  : t(
                      'This model catalog Bundle has a problem and cannot be published: {{code}}',
                      { code: diagnostic.code }
                    )),
            })}
          </div>
          {text ? (
            <div className='text-muted-foreground text-xs'>{text.remedy}</div>
          ) : null}
        </TableCell>
        <TableCell className='align-top'>
          <CanvasRowAction
            aria-expanded={props.expanded}
            onClick={props.onToggle}
          >
            {props.expanded ? t('Collapse') : t('View details')}
          </CanvasRowAction>
        </TableCell>
      </TableRow>
      {props.expanded ? (
        <TableRow>
          <TableCell colSpan={5} className='align-top'>
            <TableRowPanel>
              {diff ? (
                <CatalogJsonDiff
                  title={t('Bundle')}
                  summary={t('Published version → this Bundle')}
                  diff={diff}
                />
              ) : (
                <pre className='overflow-x-auto font-mono text-xs whitespace-pre-wrap'>
                  {JSON.stringify(diagnostic, null, 2)}
                </pre>
              )}
            </TableRowPanel>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  )
}

export function CatalogSharedResources(props: {
  plan: Pick<
    ModelCatalogPlan,
    'changes' | 'models' | 'diagnostics' | 'decisions'
  >
  changes: CatalogSharedChange[]
  reviews: CatalogModelReview[]
  focus: CatalogSharedFocus | null
}) {
  const { t } = useTranslation()
  const [filters, setFilters] = useState<SharedFilters>(emptySharedFilters)
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [expandedKey, setExpandedKey] = useState<string | null>(null)
  // A located row stays visible even when it does not match the filters; filters stay unchanged.
  const [pinnedKey, setPinnedKey] = useState<string | null>(null)
  const sorted = useMemo(
    () => sortCatalogSharedChanges(props.changes, props.plan.decisions),
    [props.changes, props.plan.decisions]
  )
  const filtered = useMemo(
    () =>
      sorted.filter(
        (change) =>
          sharedRowKey(change) === pinnedKey ||
          matchesSharedFilters(change, filters, props.plan.decisions)
      ),
    [filters, pinnedKey, sorted, props.plan.decisions]
  )
  const pageCount = Math.max(
    1,
    Math.ceil(filtered.length / pagination.pageSize)
  )
  const effectivePagination = {
    ...pagination,
    pageIndex: Math.min(pagination.pageIndex, pageCount - 1),
  }
  const table = useReactTable({
    data: filtered,
    columns: [{ id: 'resource', accessorFn: sharedRowKey }],
    state: { pagination: effectivePagination },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(effectivePagination) : updater
      setPagination(
        next.pageSize === effectivePagination.pageSize
          ? next
          : { ...next, pageIndex: 0 }
      )
    },
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })
  const visible = table.getRowModel().rows.map((row) => row.original)
  const stops = useMemo(
    () => catalogPlanStops(props.plan, catalogDiagnosticKnown),
    [props.plan]
  )
  const focus = props.focus
  const focusedRow = useRef<HTMLTableRowElement>(null)
  const filtersRef = useRef(filters)
  filtersRef.current = filters
  useEffect(() => {
    if (!focus) return
    const rowKey = sharedRowKey(focus)
    const index = sorted
      .filter(
        (change) =>
          sharedRowKey(change) === rowKey ||
          matchesSharedFilters(change, filtersRef.current, props.plan.decisions)
      )
      .findIndex((change) => sharedRowKey(change) === rowKey)
    if (index < 0) return
    setPinnedKey(rowKey)
    setPagination((value) => ({
      ...value,
      pageIndex: Math.floor(index / value.pageSize),
    }))
    setExpandedKey(rowKey)
    const frame = window.requestAnimationFrame(() =>
      focusedRow.current?.scrollIntoView({ block: 'nearest' })
    )
    return () => window.cancelAnimationFrame(frame)
  }, [focus, sorted, props.plan.decisions])
  function changeFilter(next: Partial<SharedFilters>) {
    setFilters((value) => ({ ...value, ...next }))
    setPagination((value) => ({ ...value, pageIndex: 0 }))
    setExpandedKey(null)
    setPinnedKey(null)
  }
  const changeOptions = [
    ['CHANGED', t('Changed')],
    ['CREATE', t('New')],
    ['NEW_VERSION', t('New version')],
    ['ADMIN_KEPT', t('Admin version kept')],
    ['CONFLICT', t('In conflict')],
    ['UNCHANGED', t('Unchanged')],
  ] as const
  return (
    <div className='space-y-3'>
      <DataTableColumnFilterPanel
        activeCount={
          Object.values(filters).filter((value) => value !== 'ALL').length
        }
        onClear={() => changeFilter(emptySharedFilters)}
      >
        <DataTableColumnFilterField label={t('Resource type')}>
          <Select
            value={filters.resourceType}
            onValueChange={(value) =>
              changeFilter({
                resourceType: (value ?? 'ALL') as SharedFilters['resourceType'],
              })
            }
          >
            <SelectTrigger className='w-full' aria-label={t('Resource type')}>
              <CanvasLocalizedSelectValue
                value={
                  filters.resourceType === 'ALL' ? '' : filters.resourceType
                }
                displayValue={
                  filters.resourceType === 'ALL'
                    ? undefined
                    : catalogResourceTypeLabel(t, filters.resourceType)
                }
                emptyLabelKey='All resource types'
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='ALL'>{t('All resource types')}</SelectItem>
              {catalogSharedResourceTypes.map((resourceType) => (
                <SelectItem key={resourceType} value={resourceType}>
                  {catalogResourceTypeLabel(t, resourceType)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </DataTableColumnFilterField>
        <DataTableColumnFilterField label={t('Change in this Bundle')}>
          <Select
            value={filters.change}
            onValueChange={(value) =>
              changeFilter({
                change: (value ?? 'ALL') as SharedFilters['change'],
              })
            }
          >
            <SelectTrigger
              className='w-full'
              aria-label={t('Change in this Bundle')}
            >
              <CanvasLocalizedSelectValue
                value={filters.change === 'ALL' ? '' : filters.change}
                displayValue={
                  changeOptions.find(([value]) => value === filters.change)?.[1]
                }
                emptyLabelKey='All change types'
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='ALL'>{t('All change types')}</SelectItem>
              {changeOptions.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </DataTableColumnFilterField>
      </DataTableColumnFilterPanel>
      <StaticDataTable
        className='max-w-full overflow-x-auto'
        containerProps={{
          role: 'region',
          'aria-label': t('Shared resources'),
          tabIndex: 0,
        }}
        tableClassName='min-w-[880px] table-fixed'
        emptyContent={t('No resources match the filters.')}
        columns={[
          {
            id: 'resource-type',
            className: canvasStaticColumnWidth.standard,
            header: t('Resource type'),
          },
          {
            id: 'key',
            className: canvasStaticColumnWidth.wide,
            header: t('Key'),
          },
          {
            id: 'change',
            className: canvasStaticColumnWidth.standard,
            header: t('Change in this Bundle'),
          },
          {
            id: 'impact',
            className: canvasStaticColumnWidth.detail,
            header: t('Impact'),
          },
          {
            id: 'actions',
            className: canvasStaticColumnWidth.compact,
            header: t('Action'),
          },
        ]}
        data={[...stops, ...visible]}
        getRowKey={(row) =>
          'code' in row ? `stop:${row.code}:${row.jsonPath}` : sharedRowKey(row)
        }
        renderRow={(row) => {
          if ('code' in row) {
            const stopKey = `stop:${row.code}:${row.jsonPath}`
            return (
              <PlanStopRow
                key={stopKey}
                diagnostic={row}
                plan={props.plan}
                expanded={expandedKey === stopKey}
                onToggle={() =>
                  setExpandedKey(expandedKey === stopKey ? null : stopKey)
                }
              />
            )
          }
          const change = row
          const rowKey = sharedRowKey(change)
          const kind = catalogSharedChangeKind(change, props.plan.decisions)
          const expanded = expandedKey === rowKey
          const detailId = `${sharedRowId(change)}-detail`
          return (
            <Fragment key={rowKey}>
              <TableRow
                id={sharedRowId(change)}
                ref={
                  focus && sharedRowKey(focus) === rowKey
                    ? focusedRow
                    : undefined
                }
                className='align-top [&>td]:whitespace-normal'
              >
                <TableCell className='align-top'>
                  {catalogResourceTypeLabel(t, change.resourceType)}
                </TableCell>
                <TableCell className='max-w-0 align-top font-mono text-xs break-all'>
                  {change.key}
                </TableCell>
                <TableCell className='align-top'>
                  <div className='space-y-1'>
                    <Badge className={catalogChangeBadgeClass(kind)}>
                      {catalogSharedChangeLabel(t, kind)}
                    </Badge>
                    {kind === 'NEW_VERSION' && (
                      <div className='text-muted-foreground text-xs tabular-nums'>
                        v{change.currentVersion} → v{change.proposedVersion}
                      </div>
                    )}
                  </div>
                </TableCell>
                <TableCell className='align-top text-sm [overflow-wrap:anywhere]'>
                  <ImpactCell
                    change={change}
                    plan={props.plan}
                    reviews={props.reviews}
                  />
                  {!catalogSharedHasChange(kind) ? null : (
                    <UnsupportedImportNote
                      paths={catalogProfileUnsupported(
                        change,
                        props.plan.changes
                      )}
                    />
                  )}
                </TableCell>
                <TableCell className='align-top'>
                  {!catalogSharedHasChange(kind) ? (
                    '—'
                  ) : (
                    <CanvasRowAction
                      aria-expanded={expanded}
                      aria-controls={expanded ? detailId : undefined}
                      onClick={() => setExpandedKey(expanded ? null : rowKey)}
                    >
                      {expanded ? t('Collapse') : t('View details')}
                    </CanvasRowAction>
                  )}
                </TableCell>
              </TableRow>
              {expanded && catalogSharedHasChange(kind) && (
                <TableRow id={detailId}>
                  <TableCell colSpan={5} className='align-top'>
                    <TableRowPanel>
                      <SharedResourceDetail change={change} />
                    </TableRowPanel>
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          )
        }}
      />
      <DataTablePagination table={table} />
    </div>
  )
}

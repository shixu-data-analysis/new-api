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
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft, Gift, Mail, MessageSquare } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DataTableColumnHeader } from '@/components/data-table'
import { DataTableColumnFilterField } from '@/components/data-table/toolbar/column-filter-panel'
import { DateTimePicker } from '@/components/datetime-picker'
import {
  sideDrawerContentClassName,
  sideDrawerFooterClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
  SideDrawerSection,
} from '@/components/drawer-layout'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { toIntlLocale } from '@/i18n/languages'

import { agentQualificationLabelKey } from '../agent-earnings-format'
import { agentFilterQuery } from '../agent-filter-query'
import {
  deductCanvasPointLot,
  createCanvasOrderPointReturn,
  getCanvasAdminCustomer,
  getCanvasAdminCustomerPointLots,
  getCanvasAdminCustomers,
  grantCanvasManualBonus,
  grantCanvasPaidCorrection,
  previewCanvasOrderPointReturn,
} from '../api'
import { factValueLabels } from '../business-facts'
import { SELECTED_CUSTOMER_MAIL_LIMIT } from '../customer-notices-api'
import {
  bonusAdjustmentSchema,
  deductionSchema,
  paidCorrectionSchema,
  pointReturnSchema,
  type BonusAdjustmentValues,
  type DeductionValues,
  type PaidCorrectionValues,
  type PointReturnValues,
} from '../form-validation'
import { formatCanvasDateTime, formatMoneyMinor } from '../formatters'
import {
  canMessageCustomer,
  useOpenSupportConversation,
} from '../support-open-conversation'
import type {
  CanvasAdminCustomerListItem,
  CanvasAdminCustomer,
  CanvasAdminCustomerPointBalance,
  CanvasAdminPointLot,
  CanvasAdminRechargeOrder,
  CanvasPage,
  CanvasOrderPointReturnPreview,
} from '../types'
import { useServerTableState } from '../use-server-table-state'
import { AdminCustomerOperations } from './AdminCustomerOperations'
import { BusinessTerm } from './BusinessTerm'
import { CanvasLocalizedSelectValue } from './CanvasLocalizedSelectValue'
import { CanvasRechargeOrderSummary } from './CanvasRechargeOrder'
import { CanvasServerTable } from './CanvasServerTable'
import { CopyableText } from './CopyableText'
import { CustomerMailDialog } from './CustomerMailDialog'
import { CustomerPriceAssignment } from './CustomerPriceAssignment'
import { CustomerSuspensionDialog } from './CustomerSuspensionDialog'
import { ALL_OPTION_VALUE, DashboardAgentSelect } from './DashboardSearchSelect'
import { RecentActivity } from './RecentActivity'
import type { SearchSelectOption } from './SearchSelect'

type AdjustmentAction = 'bonus' | 'paid' | 'deduction' | 'return'
type PendingAction = AdjustmentAction | null

function errorPayload(error: unknown): Record<string, unknown> | null {
  if (!error || typeof error !== 'object') return null
  if ('response' in error) {
    const response = error.response
    if (
      response &&
      typeof response === 'object' &&
      'data' in response &&
      response.data &&
      typeof response.data === 'object'
    ) {
      return response.data as Record<string, unknown>
    }
  }
  return error as Record<string, unknown>
}

/** The agent whose invite code activated a customer, linked to the agent's own statistics. */
function ReferringAgent({
  agent,
  onOpen,
}: {
  agent: CanvasAdminCustomer['referralAgent']
  onOpen?: () => void
}) {
  const { t } = useTranslation()
  if (!agent) {
    return <span className='text-muted-foreground'>{t('No agent')}</span>
  }
  const name = agent.username ?? '—'
  if (!agent.customerId) return name
  return (
    <Link
      to='/canvas-cloud/$section'
      params={{ section: 'customers' }}
      search={{ customerId: agent.customerId, tab: 'agent-statistics' }}
      className='text-primary focus-visible:ring-ring font-normal underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none'
      onClick={onOpen}
    >
      {name}
    </Link>
  )
}

export function AdminPointAdjustments({
  customerId: controlledCustomerId,
  onCustomerChange,
  orderId,
  pointLotId,
  customerDetailTab,
  titleActionSlot,
  onOpenSupportConversation,
}: {
  customerId?: string
  onCustomerChange?: (customerId?: string) => void
  orderId?: string
  pointLotId?: string
  customerDetailTab?: 'agent-statistics'
  /** Where the list puts 发邮件给全部有效客户, left of Refresh. */
  titleActionSlot?: HTMLElement | null
  /** Shows 发消息, which opens the customer's support conversation (SUPPORT-PROACTIVE-001). */
  onOpenSupportConversation?: (conversationId: string) => void
}) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const openSupport = useOpenSupportConversation((conversationId) =>
    onOpenSupportConversation?.(conversationId)
  )
  const [localCustomer, setLocalCustomer] =
    useState<CanvasAdminCustomer | null>(null)
  const listScrollY = useRef(0)
  const [selectedOrder, setSelectedOrder] =
    useState<CanvasAdminRechargeOrder | null>(null)
  const [selectedLot, setSelectedLot] = useState<CanvasAdminPointLot | null>(
    null
  )
  const [sheetAction, setSheetAction] = useState<AdjustmentAction | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingAction>(null)
  const [pointReturnPreview, setPointReturnPreview] =
    useState<CanvasOrderPointReturnPreview | null>(null)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [customerStatus, setCustomerStatus] = useState('')
  const [agentIdentity, setAgentIdentity] = useState<
    'ALL' | 'AGENT' | 'CUSTOMER'
  >('ALL')
  // CUSTOMER-AGENT-RECHARGE-001: the referring agent and recharge filters.
  const filterId = useId()
  const allAgents: SearchSelectOption = {
    value: ALL_OPTION_VALUE,
    label: t('All agents'),
  }
  const [referralAgent, setReferralAgent] =
    useState<SearchSelectOption>(allAgents)
  const [recharge, setRecharge] = useState<'' | 'RECHARGED' | 'NOT_RECHARGED'>(
    ''
  )
  const [refreshingCustomer, setRefreshingCustomer] = useState(false)
  // COMMUNITY-CONVENTION-001: customers picked for a mail, and the open mail or suspension dialog.
  const [mailSelection, setMailSelection] = useState<
    Map<string, CanvasAdminCustomerPointBalance>
  >(() => new Map())
  // The newest selection, so two clicks before a render both count.
  const mailSelectionRef = useRef(mailSelection)
  const changeMailSelection = (
    next: Map<string, CanvasAdminCustomerPointBalance>
  ) => {
    mailSelectionRef.current = next
    setMailSelection(next)
  }
  const [mailAudience, setMailAudience] = useState<
    'selected' | 'allActive' | 'customer' | null
  >(null)
  const [statusAction, setStatusAction] = useState<
    'suspend' | 'restore' | null
  >(null)
  const submittingAction = useRef(false)
  const customersState = useServerTableState('createdAt')
  const setCustomersPagination = customersState.setPagination
  const customerId = controlledCustomerId ?? localCustomer?.customerId

  useEffect(() => {
    setCustomersPagination((value) =>
      value.pageIndex === 0 ? value : { ...value, pageIndex: 0 }
    )
  }, [
    agentIdentity,
    customerStatus,
    recharge,
    referralAgent.value,
    setCustomersPagination,
  ])

  const customersQueryKey = [
    'canvas-cloud',
    'admin',
    'customers',
    customersState.query,
    customerStatus,
    agentIdentity,
    referralAgent.value,
    recharge,
  ] as const
  const customers = useQuery({
    queryKey: customersQueryKey,
    queryFn: ({ signal }) =>
      getCanvasAdminCustomers(
        {
          ...customersState.query,
          ...(customerStatus
            ? { status: customerStatus as 'ACTIVE' | 'SUSPENDED' | 'CLOSED' }
            : {}),
          agentIdentity,
          ...agentFilterQuery(referralAgent),
          ...(recharge ? { recharge } : {}),
        },
        signal
      ),
  })
  const customerDetail = useQuery({
    queryKey: ['canvas-cloud', 'admin-customer', customerId, 'detail'],
    queryFn: ({ signal }) => {
      if (!customerId) throw new Error('Customer ID is required')
      return getCanvasAdminCustomer(customerId, signal)
    },
    enabled: Boolean(customerId),
  })
  const customer =
    customerDetail.data ??
    (localCustomer?.customerId === customerId ? localCustomer : null)
  useEffect(() => {
    if (!customerId && listScrollY.current > 0) {
      requestAnimationFrame(() => window.scrollTo({ top: listScrollY.current }))
    }
  }, [customerId])

  const bonusForm = useForm<BonusAdjustmentValues>({
    resolver: zodResolver(bonusAdjustmentSchema),
    mode: 'onTouched',
    defaultValues: { points: '', expiresAt: undefined, reason: '' },
  })
  const paidForm = useForm<PaidCorrectionValues>({
    resolver: zodResolver(
      paidCorrectionSchema(selectedOrder?.remainingCorrectionPoints ?? '0')
    ),
    mode: 'onTouched',
    defaultValues: { rechargeOrderId: '', points: '', reason: '' },
  })
  const deductionForm = useForm<DeductionValues>({
    resolver: zodResolver(deductionSchema(selectedLot?.availablePoints ?? '0')),
    mode: 'onTouched',
    defaultValues: { pointLotId: '', points: '', reason: '' },
  })
  const pointReturnForm = useForm<PointReturnValues>({
    resolver: zodResolver(
      pointReturnSchema(selectedOrder?.availablePaidPoints ?? '0')
    ),
    mode: 'onTouched',
    defaultValues: { rechargeOrderId: '', points: '', reason: '' },
  })
  const pointReturnPoints = pointReturnForm.watch('points')
  const previousControlledCustomerId = useRef(controlledCustomerId)

  const closeAdjustmentSheet = () => {
    setSheetAction(null)
    setPendingAction(null)
    setSelectedOrder(null)
    setSelectedLot(null)
    bonusForm.reset()
    paidForm.reset()
    deductionForm.reset()
    pointReturnForm.reset()
    setPointReturnPreview(null)
    submittingAction.current = false
  }
  useEffect(() => {
    if (previousControlledCustomerId.current === controlledCustomerId) return
    previousControlledCustomerId.current = controlledCustomerId
    setLocalCustomer(null)
    setSheetAction(null)
    setPendingAction(null)
    setSelectedOrder(null)
    setSelectedLot(null)
    setPointReturnPreview(null)
    setDiscardOpen(false)
    bonusForm.reset()
    paidForm.reset()
    deductionForm.reset()
    pointReturnForm.reset()
    submittingAction.current = false
  }, [
    bonusForm,
    controlledCustomerId,
    deductionForm,
    paidForm,
    pointReturnForm,
  ])
  const returnToCustomerList = () => {
    closeAdjustmentSheet()
    setLocalCustomer(null)
    onCustomerChange?.(undefined)
  }
  const openCustomer = (value: CanvasAdminCustomer) => {
    listScrollY.current = window.scrollY
    setLocalCustomer(value)
    onCustomerChange?.(value.customerId)
  }
  const openBonusSheet = () => {
    closeAdjustmentSheet()
    setSheetAction('bonus')
  }
  const openPaidSheet = (order: CanvasAdminRechargeOrder) => {
    closeAdjustmentSheet()
    setSelectedOrder(order)
    paidForm.reset({ rechargeOrderId: order.id, points: '', reason: '' })
    setSheetAction('paid')
  }
  const openDeductionSheet = (lot: CanvasAdminPointLot) => {
    closeAdjustmentSheet()
    setSelectedLot(lot)
    deductionForm.reset({ pointLotId: lot.id, points: '', reason: '' })
    setSheetAction('deduction')
  }
  const openReturnSheet = (order: CanvasAdminRechargeOrder) => {
    closeAdjustmentSheet()
    setSelectedOrder(order)
    pointReturnForm.reset({
      rechargeOrderId: order.id,
      points: '',
      reason: '',
    })
    setSheetAction('return')
  }
  const adjustmentDirty =
    (sheetAction === 'bonus' && bonusForm.formState.isDirty) ||
    (sheetAction === 'paid' && paidForm.formState.isDirty) ||
    (sheetAction === 'deduction' && deductionForm.formState.isDirty) ||
    (sheetAction === 'return' && pointReturnForm.formState.isDirty)
  const requestCloseAdjustmentSheet = () => {
    if (mutationPending) return
    if (adjustmentDirty) setDiscardOpen(true)
    else closeAdjustmentSheet()
  }

  const refreshCustomerRecord = async () => {
    if (!customerId) return false
    setRefreshingCustomer(true)
    try {
      await queryClient.invalidateQueries({ queryKey: ['canvas-cloud'] })
      const refreshed = await customerDetail.refetch()
      const latest = refreshed.data
      if (!latest) throw new Error('Selected customer was not returned')
      setLocalCustomer(latest)
      return true
    } catch {
      toast.error(
        t(
          'Points were adjusted, but the latest customer balance could not be loaded. Try refreshing the record.'
        )
      )
      return false
    } finally {
      setRefreshingCustomer(false)
    }
  }

  const showMutationError = (error: unknown) => {
    setPendingAction(null)
    const payload = errorPayload(error)
    const requestId =
      typeof payload?.requestId === 'string' ? payload.requestId : undefined
    toast.error(t('Point adjustment failed'), {
      description: requestId
        ? `${t('{{label}}: ', { label: t('Request ID') })}${requestId}`
        : undefined,
    })
  }
  const finishSuccessfulAdjustment = async (message: string) => {
    toast.success(message)
    closeAdjustmentSheet()
    await refreshCustomerRecord()
  }

  const bonusMutation = useMutation({
    mutationFn: (values: BonusAdjustmentValues) => {
      if (!customerId) throw new Error('Customer selection is required')
      return grantCanvasManualBonus({
        customerId,
        points: values.points,
        expiresAt: values.expiresAt.toISOString(),
        reason: values.reason,
      })
    },
    onSuccess: () => finishSuccessfulAdjustment(t('Bonus points granted')),
    onError: showMutationError,
  })
  const paidMutation = useMutation({
    mutationFn: (values: PaidCorrectionValues) =>
      grantCanvasPaidCorrection(values),
    onSuccess: () => finishSuccessfulAdjustment(t('Paid points corrected')),
    onError: showMutationError,
  })
  const deductionMutation = useMutation({
    mutationFn: (values: DeductionValues) => deductCanvasPointLot(values),
    onSuccess: () => finishSuccessfulAdjustment(t('Points deducted')),
    onError: async (error) => {
      const payload = errorPayload(error)
      if (payload?.code !== 'INSUFFICIENT_AVAILABLE_POINTS' || !customerId) {
        showMutationError(error)
        return
      }
      setPendingAction(null)
      const lotsQueryKey = [
        'canvas-cloud',
        'admin-customer',
        customerId,
        'point-lots',
      ] as const
      await queryClient.refetchQueries({ queryKey: lotsQueryKey })
      const pages = queryClient.getQueriesData<CanvasPage<CanvasAdminPointLot>>(
        {
          queryKey: lotsQueryKey,
        }
      )
      const latestLot = pages
        .flatMap(([, page]) => page?.items ?? [])
        .find((lot) => lot.id === selectedLot?.id)
      if (latestLot) setSelectedLot(latestLot)
      const availablePoints = latestLot?.availablePoints ?? '0'
      deductionForm.reset({
        pointLotId: selectedLot?.id ?? '',
        points: '',
        reason: deductionForm.getValues('reason'),
      })
      toast.error(
        t(
          'Deduction cannot exceed current available points {{points}}. Please enter a new amount.',
          { points: availablePoints }
        )
      )
    },
  })
  const pointReturnPreviewMutation = useMutation({
    mutationFn: (values: PointReturnValues) =>
      previewCanvasOrderPointReturn({
        rechargeOrderId: values.rechargeOrderId,
        points: values.points,
      }),
    onSuccess: (preview) => {
      setPointReturnPreview(preview)
      setPendingAction('return')
    },
    onError: showMutationError,
  })
  const pointReturnMutation = useMutation({
    mutationFn: (values: PointReturnValues) => {
      if (!pointReturnPreview) {
        throw new Error('Point-return review is required')
      }
      return createCanvasOrderPointReturn({
        rechargeOrderId: values.rechargeOrderId,
        points: values.points,
        reason: values.reason,
        expectedAvailablePaidPoints: pointReturnPreview.availablePaidPoints,
        expectedCumulativeReturnedPoints:
          pointReturnPreview.cumulativeReturnedPoints,
        expectedReferenceAmountMinor: pointReturnPreview.referenceAmountMinor,
      })
    },
    onSuccess: () => finishSuccessfulAdjustment(t('Points returned')),
    onError: (error) => {
      const payload = errorPayload(error)
      if (payload?.code === 'STALE_POINT_RETURN_REVIEW') {
        setPendingAction(null)
        setPointReturnPreview(null)
        toast.error(t('Point return values changed. Review the latest values.'))
        return
      }
      showMutationError(error)
    },
  })

  const reviewPointReturn = (values: PointReturnValues) => {
    if (submittingAction.current) return
    submittingAction.current = true
    pointReturnPreviewMutation.mutate(values, {
      onSettled: () => {
        submittingAction.current = false
      },
    })
  }

  const reviewDeduction = async (values: DeductionValues) => {
    if (!customerId || submittingAction.current) return
    submittingAction.current = true
    try {
      const page = await getCanvasAdminCustomerPointLots(customerId, {
        lotId: values.pointLotId,
        page: 1,
        pageSize: 20,
        sortBy: 'issuedAt',
        sortOrder: 'desc',
      })
      const latestLot = page.items.find((lot) => lot.id === values.pointLotId)
      if (!latestLot) throw new Error('Selected Point Lot was not returned')
      setSelectedLot(latestLot)
      if (BigInt(values.points) > BigInt(latestLot.availablePoints)) {
        deductionForm.reset({
          pointLotId: latestLot.id,
          points: '',
          reason: values.reason,
        })
        toast.error(
          t(
            'Deduction cannot exceed current available points {{points}}. Please enter a new amount.',
            { points: formatPoints(latestLot.availablePoints) }
          )
        )
        return
      }
      setPendingAction('deduction')
    } catch {
      toast.error(t('Point adjustment failed'))
    } finally {
      submittingAction.current = false
    }
  }

  const confirmPendingAction = () => {
    if (!pendingAction || submittingAction.current) return
    submittingAction.current = true
    const options = {
      onSettled: () => {
        submittingAction.current = false
      },
    }
    if (pendingAction === 'bonus') {
      bonusMutation.mutate(bonusForm.getValues(), options)
    } else if (pendingAction === 'paid') {
      paidMutation.mutate(paidForm.getValues(), options)
    } else if (pendingAction === 'deduction') {
      deductionMutation.mutate(deductionForm.getValues(), options)
    } else {
      pointReturnMutation.mutate(pointReturnForm.getValues(), options)
    }
  }

  const pageCustomers = customers.data?.items ?? []
  const customerRecentDays = customers.data?.recentDays ?? []
  const allPageSelected =
    pageCustomers.length > 0 &&
    pageCustomers.every((row) => mailSelection.has(row.customerId))
  const toggleMailSelection = (
    rows: CanvasAdminCustomerPointBalance[],
    checked: boolean
  ) => {
    const next = new Map(mailSelectionRef.current)
    for (const row of rows) {
      if (checked) next.set(row.customerId, row)
      else next.delete(row.customerId)
    }
    if (next.size > SELECTED_CUSTOMER_MAIL_LIMIT) {
      toast.error(
        t(
          'Select at most {{count}} customers; to reach everyone, email every active customer.',
          { count: SELECTED_CUSTOMER_MAIL_LIMIT }
        )
      )
      return
    }
    changeMailSelection(next)
  }
  const formatPoints = (value: string) =>
    new Intl.NumberFormat(toIntlLocale(i18n.language)).format(BigInt(value))
  const activeFilterCount =
    (customerStatus ? 1 : 0) +
    (agentIdentity !== 'ALL' ? 1 : 0) +
    (referralAgent.value !== ALL_OPTION_VALUE ? 1 : 0) +
    (recharge ? 1 : 0)
  const customerColumns: ColumnDef<CanvasAdminCustomerListItem, unknown>[] = [
    {
      id: 'select',
      enableHiding: false,
      enableSorting: false,
      header: () => (
        <Checkbox
          aria-label={t('Select all on this page')}
          checked={allPageSelected}
          indeterminate={
            !allPageSelected &&
            pageCustomers.some((row) => mailSelection.has(row.customerId))
          }
          onCheckedChange={(checked) =>
            toggleMailSelection(pageCustomers, checked)
          }
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label={t('Select {{title}}', {
            title: row.original.username ?? '—',
          })}
          checked={mailSelection.has(row.original.customerId)}
          onCheckedChange={(checked) =>
            toggleMailSelection([row.original], checked)
          }
        />
      ),
      size: 48,
    },
    {
      id: 'customer',
      accessorKey: 'username',
      // The row's identifying column cannot be hidden.
      enableHiding: false,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('Username')} />
      ),
      meta: { label: t('Username') },
      cell: ({ row }) => {
        const username = row.original.username ?? '—'
        return (
          <span className='inline-flex items-center gap-2'>
            <a
              href={`/canvas-cloud/customers?customerId=${encodeURIComponent(row.original.customerId)}`}
              className='text-primary focus-visible:ring-ring font-normal underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none'
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) {
                  return
                }
                event.preventDefault()
                openCustomer(row.original)
              }}
            >
              {username}
            </a>
            <CopyableText value={username} hideValue />
          </span>
        )
      },
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('Status')} />
      ),
      meta: { label: t('Status') },
      cell: ({ row }) => (
        <BusinessTerm kind='customerStatus' value={row.original.status} />
      ),
    },
    {
      id: 'agentIdentity',
      accessorFn: (customer) => customer.isAgent,
      header: t('Agent identity'),
      meta: { label: t('Agent identity') },
      enableSorting: false,
      cell: ({ row }) =>
        row.original.isAgent ? t('Agent') : t('Regular customer'),
    },
    {
      id: 'referralAgent',
      accessorFn: (customer) => customer.referralAgent?.username ?? null,
      header: t('Referring agent'),
      meta: { label: t('Referring agent') },
      enableSorting: false,
      cell: ({ row }) => (
        <ReferringAgent
          agent={row.original.referralAgent}
          onOpen={() => {
            listScrollY.current = window.scrollY
          }}
        />
      ),
    },
    {
      id: 'rechargedPoints',
      accessorKey: 'rechargedPoints',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('Total recharged points')}
        />
      ),
      meta: { label: t('Total recharged points'), align: 'end' },
      cell: ({ row }) =>
        row.original.rechargedPoints === '0' ? (
          <div className='text-muted-foreground text-right'>
            {t('Not recharged')}
          </div>
        ) : (
          <div className='text-right tabular-nums'>
            {formatPoints(row.original.rechargedPoints)}
          </div>
        ),
    },
    {
      id: 'grantedBonusPoints',
      accessorKey: 'grantedBonusPoints',
      header: t('Total granted bonus points'),
      meta: { label: t('Total granted bonus points'), align: 'end' },
      enableSorting: false,
      cell: ({ row }) => (
        <div className='text-right tabular-nums'>
          {formatPoints(row.original.grantedBonusPoints)}
        </div>
      ),
    },
    {
      id: 'availablePoints',
      accessorKey: 'availablePoints',
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={t('Available points')} />
      ),
      meta: { label: t('Available points'), align: 'end' },
      cell: ({ row }) => (
        <div className='text-right tabular-nums'>
          {formatPoints(row.original.availablePoints)}
        </div>
      ),
    },
    {
      id: 'activeDays',
      accessorKey: 'activeDays',
      header: ({ column }) => (
        <DataTableColumnHeader
          column={column}
          title={t('Active in the last 7 days')}
        />
      ),
      meta: { label: t('Active in the last 7 days') },
      cell: ({ row }) => (
        <RecentActivity
          recentDays={customerRecentDays}
          activeDays={row.original.activeDays}
        />
      ),
    },
  ]

  if (!customer) {
    if (customerId && customerDetail.isLoading) {
      return <p>{t('Loading customer details...')}</p>
    }
    if (customerId && customerDetail.isError) {
      return (
        <div role='alert' className='space-y-3'>
          <p>{t('Unable to load customer details')}</p>
          <Button variant='outline' onClick={() => customerDetail.refetch()}>
            {t('Retry')}
          </Button>
          <Button variant='ghost' onClick={returnToCustomerList}>
            {t('Back to customer list')}
          </Button>
        </div>
      )
    }
    return (
      <Card>
        {titleActionSlot
          ? createPortal(
              <Button
                variant='outline'
                size='sm'
                onClick={() => setMailAudience('allActive')}
              >
                <Mail className='size-4' />
                {t('Email every active customer')}
              </Button>,
              titleActionSlot
            )
          : null}
        {mailAudience === 'allActive' || mailAudience === 'selected' ? (
          <CustomerMailDialog
            audience={
              mailAudience === 'allActive'
                ? { kind: 'allActive' }
                : { kind: 'selected', customers: [...mailSelection.values()] }
            }
            onSent={() => changeMailSelection(new Map())}
            onClose={() => setMailAudience(null)}
          />
        ) : null}
        <CardContent>
          <CanvasServerTable
            data={customers.data?.items ?? []}
            columns={customerColumns}
            total={customers.data?.total ?? 0}
            state={customersState}
            searchLabel={t('Username')}
            loading={customers.isLoading || customers.isFetching}
            error={customers.isError}
            onRetry={() => void customers.refetch()}
            emptyTitle={t('No customers')}
            filteredEmptyTitle={t('No matching results')}
            additionalFilters={
              <>
                <DataTableColumnFilterField label={t('Status')}>
                  <Select
                    value={customerStatus || 'ALL'}
                    onValueChange={(value) =>
                      setCustomerStatus(value === 'ALL' ? '' : (value ?? ''))
                    }
                  >
                    <SelectTrigger className='w-full'>
                      <CanvasLocalizedSelectValue
                        value={customerStatus}
                        emptyLabelKey='All statuses'
                        termKind='customerStatus'
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='ALL'>{t('All statuses')}</SelectItem>
                      {['ACTIVE', 'SUSPENDED', 'CLOSED'].map((value) => (
                        <SelectItem key={value} value={value}>
                          <BusinessTerm kind='customerStatus' value={value} />
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </DataTableColumnFilterField>
                <DataTableColumnFilterField label={t('Agent identity')}>
                  <Select
                    value={agentIdentity}
                    onValueChange={(value) =>
                      setAgentIdentity(value as 'ALL' | 'AGENT' | 'CUSTOMER')
                    }
                  >
                    <SelectTrigger
                      className='w-full'
                      aria-label={t('Agent identity')}
                    >
                      <CanvasLocalizedSelectValue
                        value={agentIdentity === 'ALL' ? '' : agentIdentity}
                        emptyLabelKey='All identities'
                        displayValue={
                          agentIdentity === 'AGENT'
                            ? t('Agent')
                            : t('Regular customer')
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='ALL'>{t('All identities')}</SelectItem>
                      <SelectItem value='AGENT'>{t('Agent')}</SelectItem>
                      <SelectItem value='CUSTOMER'>
                        {t('Regular customer')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </DataTableColumnFilterField>
                <DataTableColumnFilterField
                  label={t('Referring agent')}
                  htmlFor={`${filterId}-referral-agent`}
                >
                  <DashboardAgentSelect
                    id={`${filterId}-referral-agent`}
                    value={referralAgent}
                    onChange={setReferralAgent}
                  />
                </DataTableColumnFilterField>
                <DataTableColumnFilterField label={t('Recharge status')}>
                  <Select
                    value={recharge || 'ALL'}
                    onValueChange={(value) =>
                      setRecharge(
                        value === 'RECHARGED' || value === 'NOT_RECHARGED'
                          ? value
                          : ''
                      )
                    }
                  >
                    <SelectTrigger
                      className='w-full'
                      aria-label={t('Recharge status')}
                    >
                      <CanvasLocalizedSelectValue
                        value={recharge}
                        emptyLabelKey='All recharge statuses'
                        displayValue={
                          recharge === 'RECHARGED'
                            ? t('Recharged')
                            : t('Not recharged')
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='ALL'>
                        {t('All recharge statuses')}
                      </SelectItem>
                      <SelectItem value='RECHARGED'>
                        {t('Recharged')}
                      </SelectItem>
                      <SelectItem value='NOT_RECHARGED'>
                        {t('Not recharged')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </DataTableColumnFilterField>
              </>
            }
            selectionActions={
              mailSelection.size ? (
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setMailAudience('selected')}
                >
                  <Mail className='size-4' />
                  {t('Send email ({{count}})', { count: mailSelection.size })}
                </Button>
              ) : null
            }
            hasActiveFilters={activeFilterCount > 0}
            activeFilterCount={activeFilterCount}
            onResetFilters={() => {
              setCustomerStatus('')
              setAgentIdentity('ALL')
              setReferralAgent(allAgents)
              setRecharge('')
            }}
            initialColumnVisibility={{ grantedBonusPoints: false }}
            getRowId={(row) => row.customerId}
          />
        </CardContent>
      </Card>
    )
  }

  let pendingValues:
    | BonusAdjustmentValues
    | PaidCorrectionValues
    | DeductionValues
    | PointReturnValues
    | null = null
  if (pendingAction === 'bonus') pendingValues = bonusForm.getValues()
  if (pendingAction === 'paid') pendingValues = paidForm.getValues()
  if (pendingAction === 'deduction') pendingValues = deductionForm.getValues()
  if (pendingAction === 'return') pendingValues = pointReturnForm.getValues()
  let details: Array<{ label: string; value: string }> = []
  if (pendingAction === 'bonus' && pendingValues) {
    const values = pendingValues as BonusAdjustmentValues
    details = [
      { label: t('Gift points'), value: formatPoints(values.points) },
      {
        label: t('Expires at'),
        value: formatCanvasDateTime(values.expiresAt.toISOString()),
      },
      { label: t('Reason'), value: values.reason },
    ]
  } else if (pendingAction === 'paid' && pendingValues && selectedOrder) {
    const values = pendingValues as PaidCorrectionValues
    details = [
      { label: t('Recharge order'), value: selectedOrder.orderNumber },
      { label: t('Paid points'), value: formatPoints(values.points) },
      { label: t('Reason'), value: values.reason },
    ]
  } else if (pendingAction === 'deduction' && pendingValues && selectedLot) {
    const values = pendingValues as DeductionValues
    details = [
      { label: t('Customer'), value: customer.username ?? t('Unknown') },
      { label: t('Point Lot'), value: selectedLot.id },
      {
        label: t('Type'),
        value: t(factValueLabels[selectedLot.type] ?? 'Unknown'),
      },
      { label: t('Points to deduct'), value: formatPoints(values.points) },
      {
        label: t('Available points after deduction'),
        value: formatPoints(
          (
            BigInt(selectedLot.availablePoints) - BigInt(values.points)
          ).toString()
        ),
      },
      {
        label: t('Task-reserved points'),
        value: formatPoints(selectedLot.reservedPoints),
      },
      { label: t('Reason'), value: values.reason },
    ]
  } else if (pendingAction === 'return' && pendingValues && selectedOrder) {
    const values = pendingValues as PointReturnValues
    details = [
      { label: t('Recharge order'), value: selectedOrder.orderNumber },
      { label: t('Returned points'), value: formatPoints(values.points) },
      { label: t('Reason'), value: values.reason },
    ]
  }
  const mutationPending =
    bonusMutation.isPending ||
    paidMutation.isPending ||
    deductionMutation.isPending ||
    pointReturnPreviewMutation.isPending ||
    pointReturnMutation.isPending
  let sheetTitle = t('Deduct from a Point Lot')
  if (sheetAction === 'bonus') {
    sheetTitle = t('Gift points · {{username}}', {
      username: customer.username ?? '—',
    })
  }
  if (sheetAction === 'paid') sheetTitle = t('Correct Paid points')
  if (sheetAction === 'return') {
    sheetTitle = t('Return points · {{username}}', {
      username: customer.username ?? '—',
    })
  }
  if (pendingAction === 'bonus') {
    sheetTitle = t('Confirm gift · {{username}}', {
      username: customer.username ?? '—',
    })
  }
  if (pendingAction === 'paid') sheetTitle = t('Confirm Paid correction')
  if (pendingAction === 'deduction') sheetTitle = t('Confirm deduction')
  if (pendingAction === 'return') {
    sheetTitle = t('Confirm return · {{username}}', {
      username: customer.username ?? '—',
    })
  }
  let reviewLabel = t('Next')
  if (sheetAction === 'paid') reviewLabel = t('Review Paid correction')
  let submitLabel = reviewLabel
  if (pendingAction === 'bonus') submitLabel = t('Confirm gift')
  if (pendingAction === 'paid') submitLabel = t('Confirm correction')
  if (pendingAction === 'return') submitLabel = t('Confirm return points')
  if (pendingAction === 'deduction') submitLabel = t('Confirm deduction')
  const formId = `point-adjustment-${sheetAction ?? 'closed'}`
  let pointReturnDraft:
    | { referenceAmountMinor: string; remainingAvailablePaidPoints: string }
    | undefined
  if (
    selectedOrder &&
    /^(0|[1-9]\d*)$/.test(pointReturnPoints) &&
    BigInt(pointReturnPoints) > 0n &&
    BigInt(pointReturnPoints) <= BigInt(selectedOrder.availablePaidPoints)
  ) {
    const purchased = BigInt(
      selectedOrder.purchasedPoints ?? selectedOrder.expectedPaidPoints
    )
    const priorPoints = BigInt(selectedOrder.returnedPoints)
    const priorReference = BigInt(selectedOrder.returnedReferenceAmountMinor)
    if (
      purchased > 0n &&
      priorPoints + BigInt(pointReturnPoints) <= purchased
    ) {
      const cumulativeReference =
        (BigInt(selectedOrder.listedAmountMinor) *
          (priorPoints + BigInt(pointReturnPoints))) /
        purchased
      pointReturnDraft = {
        referenceAmountMinor: (cumulativeReference - priorReference).toString(),
        remainingAvailablePaidPoints: (
          BigInt(selectedOrder.availablePaidPoints) - BigInt(pointReturnPoints)
        ).toString(),
      }
    }
  }

  return (
    <div className='space-y-4'>
      <Button
        type='button'
        className='w-fit'
        variant='outline'
        onClick={returnToCustomerList}
      >
        <ArrowLeft className='size-4' />
        {t('Back to customer list')}
      </Button>
      <Card size='sm'>
        <CardContent>
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div>
              <div className='font-medium'>
                <CopyableText value={customer.username ?? '—'} />
              </div>
              <div className='text-muted-foreground mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm'>
                <span>
                  {t('{{label}}: ', { label: t('Status') })}
                  <BusinessTerm kind='customerStatus' value={customer.status} />
                </span>
                <span>
                  {t('{{label}}: ', { label: t('Agent identity') })}
                  {customer.isAgent
                    ? [
                        t('Agent'),
                        customer.agentStatus &&
                          t(agentQualificationLabelKey(customer.agentStatus)),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : t('Regular customer')}
                </span>
                {customer.isAgent ? null : (
                  <span>
                    {t('{{label}}: ', { label: t('Referring agent') })}
                    <ReferringAgent agent={customer.referralAgent} />
                  </span>
                )}
                <span>
                  {t('{{label}}: ', { label: t('Available points') })}
                  {new Intl.NumberFormat(toIntlLocale(i18n.language)).format(
                    BigInt(customer.availablePoints)
                  )}
                </span>
                <span>
                  {t('{{label}}: ', { label: t('Paid points') })}
                  {new Intl.NumberFormat(toIntlLocale(i18n.language)).format(
                    BigInt(customer.paidAvailablePoints)
                  )}
                </span>
                <span>
                  {t('{{label}}: ', { label: t('Bonus points') })}
                  {new Intl.NumberFormat(toIntlLocale(i18n.language)).format(
                    BigInt(customer.bonusAvailablePoints)
                  )}
                </span>
                {BigInt(customer.debtPoints ?? '0') > 0n ? (
                  <span>
                    {t('{{label}}: ', { label: t('Outstanding debt') })}
                    {new Intl.NumberFormat(toIntlLocale(i18n.language)).format(
                      BigInt(customer.debtPoints ?? '0')
                    )}
                  </span>
                ) : null}
                {refreshingCustomer ? (
                  <span>{t('Refreshing customer record...')}</span>
                ) : null}
              </div>
            </div>
            <div className='flex flex-wrap gap-2'>
              {onOpenSupportConversation &&
              canMessageCustomer(customer.status) ? (
                <Button
                  type='button'
                  variant='outline'
                  disabled={openSupport.isPending}
                  onClick={() => openSupport.mutate(customer.customerId)}
                >
                  <MessageSquare className='size-4' />
                  {t('Send message')}
                </Button>
              ) : null}
              <Button
                type='button'
                variant='outline'
                onClick={() => setMailAudience('customer')}
              >
                <Mail className='size-4' />
                {t('Send email')}
              </Button>
              {customer.status === 'ACTIVE' ||
              customer.status === 'SUSPENDED' ? (
                <Button
                  type='button'
                  variant='outline'
                  onClick={() =>
                    setStatusAction(
                      customer.status === 'ACTIVE' ? 'suspend' : 'restore'
                    )
                  }
                >
                  {t(
                    customer.status === 'ACTIVE'
                      ? 'Suspend account'
                      : 'Restore account'
                  )}
                </Button>
              ) : null}
              <Button type='button' onClick={openBonusSheet}>
                <Gift className='size-4' />
                {t('Gift points')}
              </Button>
            </div>
          </div>
          {mailAudience === 'customer' ? (
            <CustomerMailDialog
              audience={{
                kind: 'selected',
                customers: [
                  {
                    customerId: customer.customerId,
                    username: customer.username,
                    status: customer.status,
                  },
                ],
              }}
              onClose={() => setMailAudience(null)}
            />
          ) : null}
          {statusAction ? (
            <CustomerSuspensionDialog
              customer={{
                customerId: customer.customerId,
                username: customer.username,
              }}
              action={statusAction}
              onClose={() => setStatusAction(null)}
            />
          ) : null}
          <CustomerPriceAssignment
            key={customer.customerId}
            customerId={customer.customerId}
            customerName={customer.username ?? '—'}
          />
        </CardContent>
      </Card>
      <AdminCustomerOperations
        customerId={customer.customerId}
        isAgent={customer.isAgent}
        selectedOrderId={selectedOrder?.id}
        initialOrderId={orderId}
        initialLotId={pointLotId}
        initialTab={customerDetailTab}
        selectedLotId={selectedLot?.id}
        onCorrectOrder={openPaidSheet}
        onDeductLot={openDeductionSheet}
        onReturnOrder={openReturnSheet}
      />

      <Sheet
        open={sheetAction !== null}
        onOpenChange={(open) => !open && requestCloseAdjustmentSheet()}
      >
        <SheetContent
          className={sideDrawerContentClassName('sm:max-w-[640px]')}
        >
          <SheetHeader className={sideDrawerHeaderClassName()}>
            <SheetTitle>{sheetTitle}</SheetTitle>
            <SheetDescription
              className={sheetAction === 'bonus' ? 'sr-only' : undefined}
            >
              {t(
                'Review the selected customer and record, enter the adjustment, then continue to final confirmation.'
              )}
            </SheetDescription>
          </SheetHeader>

          {sheetAction === 'bonus' && pendingAction !== 'bonus' ? (
            <Form {...bonusForm}>
              <form
                id={formId}
                className={sideDrawerFormClassName()}
                onSubmit={bonusForm.handleSubmit(() =>
                  setPendingAction('bonus')
                )}
              >
                <SideDrawerSection>
                  <FormField
                    control={bonusForm.control}
                    name='points'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Gift points')} *</FormLabel>
                        <FormControl>
                          <Input inputMode='numeric' {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={bonusForm.control}
                    name='expiresAt'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Expires at')} *</FormLabel>
                        <FormControl>
                          <DateTimePicker
                            value={field.value}
                            onChange={field.onChange}
                            futureOnly
                          />
                        </FormControl>
                        <FormDescription>
                          {t('{{label}}: ', {
                            label: t('Uses your current time zone'),
                          })}
                          {Intl.DateTimeFormat().resolvedOptions().timeZone}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={bonusForm.control}
                    name='reason'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Reason')} *</FormLabel>
                        <FormControl>
                          <Textarea rows={4} maxLength={255} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </SideDrawerSection>
              </form>
            </Form>
          ) : null}

          {sheetAction === 'paid' &&
          selectedOrder &&
          pendingAction !== 'paid' ? (
            <Form {...paidForm}>
              <form
                id={formId}
                className={sideDrawerFormClassName()}
                onSubmit={paidForm.handleSubmit(() => setPendingAction('paid'))}
              >
                <SideDrawerSection>
                  <CanvasRechargeOrderSummary
                    order={selectedOrder}
                    showCorrectionDetails
                  />
                  <FormField
                    control={paidForm.control}
                    name='points'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Paid points')} *</FormLabel>
                        <FormControl>
                          <Input
                            inputMode='numeric'
                            max={selectedOrder.remainingCorrectionPoints}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={paidForm.control}
                    name='reason'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Reason')} *</FormLabel>
                        <FormControl>
                          <Textarea rows={4} maxLength={255} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </SideDrawerSection>
              </form>
            </Form>
          ) : null}

          {sheetAction === 'deduction' &&
          selectedLot &&
          pendingAction !== 'deduction' ? (
            <Form {...deductionForm}>
              <form
                id={formId}
                className={sideDrawerFormClassName()}
                onSubmit={deductionForm.handleSubmit(reviewDeduction)}
              >
                <SideDrawerSection>
                  <div className='space-y-1'>
                    <div className='text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm'>
                      <span>
                        {t('{{label}}: ', { label: t('Customer') })}
                        {customer.username ?? t('Unknown')}
                      </span>
                      <span>
                        {t('{{label}}: ', { label: t('Type') })}
                        <BusinessTerm
                          kind='pointLotType'
                          value={selectedLot.type}
                        />
                      </span>
                      <span>
                        {t('{{label}}: ', { label: t('Source') })}
                        {selectedLot.rechargeOrderNumber ??
                          t(
                            factValueLabels[selectedLot.sourceType] ?? 'Unknown'
                          )}
                      </span>
                      <span>
                        {t('{{label}}: ', { label: t('Issued at') })}
                        {formatCanvasDateTime(selectedLot.issuedAt)}
                      </span>
                      <span>
                        {t('{{label}}: ', { label: t('Available points') })}
                        {formatPoints(selectedLot.availablePoints)}
                      </span>
                      <span>
                        {t('{{label}}: ', { label: t('Task-reserved points') })}
                        {formatPoints(selectedLot.reservedPoints)}
                      </span>
                      <span>
                        {t('{{label}}: ', { label: t('Expires at') })}
                        {formatCanvasDateTime(
                          selectedLot.expiresAt,
                          t('No expiry')
                        )}
                      </span>
                    </div>
                    <details className='pt-2 text-sm'>
                      <summary className='cursor-pointer'>{t('More')}</summary>
                      <div className='mt-2'>
                        {t('{{label}}: ', { label: t('Point Lot') })}
                        <CopyableText value={selectedLot.id} />
                      </div>
                    </details>
                  </div>
                  <FormField
                    control={deductionForm.control}
                    name='points'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Points to deduct')} *</FormLabel>
                        <FormControl>
                          <Input inputMode='numeric' {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={deductionForm.control}
                    name='reason'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Reason')} *</FormLabel>
                        <FormControl>
                          <Textarea rows={4} maxLength={255} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </SideDrawerSection>
              </form>
            </Form>
          ) : null}

          {sheetAction === 'return' &&
          selectedOrder &&
          pendingAction !== 'return' ? (
            <Form {...pointReturnForm}>
              <form
                id={formId}
                className={sideDrawerFormClassName()}
                onSubmit={pointReturnForm.handleSubmit(reviewPointReturn)}
              >
                <SideDrawerSection>
                  <div className='space-y-1 text-sm'>
                    <p>
                      <strong>{t('Recharge order')}:</strong>{' '}
                      {selectedOrder.orderNumber}
                    </p>
                    <p>
                      {t('{{label}}: ', {
                        label: t('Original recharge amount'),
                      })}
                      {formatMoneyMinor(
                        selectedOrder.listedAmountMinor,
                        selectedOrder.currency
                      )}
                    </p>
                    <p>
                      {t('{{label}}: ', {
                        label: t('Original purchased points'),
                      })}
                      {formatPoints(
                        selectedOrder.purchasedPoints ??
                          selectedOrder.expectedPaidPoints
                      )}
                    </p>
                    <p>
                      {t('{{label}}: ', {
                        label: t('Currently returnable points'),
                      })}
                      {formatPoints(selectedOrder.availablePaidPoints)}
                    </p>
                  </div>
                  <FormField
                    control={pointReturnForm.control}
                    name='points'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Points to return')} *</FormLabel>
                        <FormControl>
                          <Input
                            inputMode='numeric'
                            max={selectedOrder.availablePaidPoints}
                            {...field}
                          />
                        </FormControl>
                        <FormDescription>
                          {t('Up to {{points}} points can be returned', {
                            points: formatPoints(
                              selectedOrder.availablePaidPoints
                            ),
                          })}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={pointReturnForm.control}
                    name='reason'
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t('Reason')} *</FormLabel>
                        <FormControl>
                          <Textarea rows={4} maxLength={255} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {pointReturnDraft ? (
                    <div className='space-y-1 text-sm'>
                      <p>
                        {t('{{label}}: ', {
                          label: t('Refund reference amount'),
                        })}
                        {formatMoneyMinor(
                          pointReturnDraft.referenceAmountMinor,
                          selectedOrder.currency
                        )}
                      </p>
                      <p>
                        {t('{{label}}: ', {
                          label: t('Available points after return'),
                        })}
                        {formatPoints(
                          pointReturnDraft.remainingAvailablePaidPoints
                        )}
                      </p>
                    </div>
                  ) : null}
                  <p className='text-muted-foreground text-sm'>
                    {t(
                      'The refund reference amount is for offline refund reference only and does not mean a cash refund has been completed.'
                    )}
                  </p>
                </SideDrawerSection>
              </form>
            </Form>
          ) : null}

          {pendingAction ? (
            <div className={sideDrawerFormClassName()}>
              <SideDrawerSection>
                <dl className='grid gap-4 sm:grid-cols-2'>
                  {details.map((detail) => (
                    <div key={detail.label} className='min-w-0'>
                      <dt className='text-muted-foreground text-sm'>
                        {detail.label}
                      </dt>
                      <dd className='mt-1 text-sm font-medium break-words'>
                        {detail.value}
                      </dd>
                    </div>
                  ))}
                  {pendingAction === 'return' && pointReturnPreview ? (
                    <>
                      <div>
                        <dt className='text-muted-foreground text-sm'>
                          {t('Refund reference amount')}
                        </dt>
                        <dd className='mt-1 text-sm font-medium'>
                          {formatMoneyMinor(
                            pointReturnPreview.referenceAmountMinor,
                            pointReturnPreview.currency
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className='text-muted-foreground text-sm'>
                          {t('Available points after return')}
                        </dt>
                        <dd className='mt-1 text-sm font-medium'>
                          {formatPoints(
                            pointReturnPreview.remainingAvailablePaidPoints
                          )}
                        </dd>
                      </div>
                    </>
                  ) : null}
                </dl>
              </SideDrawerSection>
            </div>
          ) : null}

          <SheetFooter className={sideDrawerFooterClassName()}>
            <Button
              type='button'
              variant='outline'
              disabled={mutationPending}
              onClick={() =>
                pendingAction
                  ? setPendingAction(null)
                  : requestCloseAdjustmentSheet()
              }
            >
              {pendingAction ? t('Back to edit') : t('Cancel')}
            </Button>
            <Button
              type={pendingAction ? 'button' : 'submit'}
              form={pendingAction ? undefined : formId}
              variant={sheetAction === 'deduction' ? 'destructive' : 'default'}
              disabled={mutationPending}
              onClick={pendingAction ? confirmPendingAction : undefined}
            >
              {submitLabel}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Discard changes?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('Your unsaved entries will be lost.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Keep editing')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setDiscardOpen(false)
                closeAdjustmentSheet()
              }}
            >
              {t('Discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

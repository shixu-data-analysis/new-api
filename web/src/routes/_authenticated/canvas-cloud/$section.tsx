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
import { createFileRoute, redirect } from '@tanstack/react-router'
import z from 'zod'

import { CanvasCloud } from '@/features/canvas-cloud'
import { isCanvasSectionAllowed } from '@/features/canvas-cloud/access'
import {
  getCanvasSession,
  isCanvasInviteRegistrationRequired,
} from '@/features/canvas-cloud/api'
import { CanvasRouteError } from '@/features/canvas-cloud/components/CanvasRouteStates'
import {
  denyCanvasRoute,
  rejectCanvasRoute,
} from '@/features/canvas-cloud/route-access'

export const invalidCanvasCloudUuidSearchValue = '__invalid_canvas_cloud_uuid__'
export const invalidCanvasCloudRuntimeView =
  '__invalid_canvas_cloud_runtime_view__'

const optionalUuidSearch = z
  .string()
  .uuid()
  .optional()
  .catch(invalidCanvasCloudUuidSearchValue)

const canvasViewSearch = z
  .string()
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined
    if (
      value === 'execution' ||
      value === 'provider' ||
      value === 'taskMedia' ||
      value === 'notifications' ||
      value === 'redeem' ||
      value === 'lots' ||
      value === 'ledger'
    ) {
      return value
    }
    return invalidCanvasCloudRuntimeView
  })

// Task-log filters other pages carry into the task log; the other task-log filters stay out of the address.
const taskLogSearch = {
  derivedExecutionStatus: z
    .enum([
      'QUEUED',
      'GENERATING',
      'DOWNLOAD_RETRYING',
      'UNKNOWN',
      'SUCCEEDED',
      'PARTIAL_SUCCESS',
      'CONFIRMED_FAILED',
      'NOT_RETRIEVED',
    ])
    .optional()
    .catch(undefined),
  upstreamTask: z.enum(['present', 'absent']).optional().catch(undefined),
  frozenResultsOnly: z.literal(true).optional().catch(undefined),
  failureReason: z
    .enum([
      'PROVIDER_OUTPUT_TOO_LARGE',
      'RETRY_EXHAUSTED',
      'PROVIDER_OUTPUT_MISSING',
    ])
    .optional()
    .catch(undefined),
  unrecognizedStatus: z.literal('present').optional().catch(undefined),
  platformIssue: z.literal('present').optional().catch(undefined),
  from: z.string().datetime({ offset: true }).optional().catch(undefined),
  to: z.string().datetime({ offset: true }).optional().catch(undefined),
  modelKey: z.string().trim().min(1).max(128).optional().catch(undefined),
  executionOrigin: z.enum(['REAL', 'MOCK']).optional().catch(undefined),
  outcome: z.literal('FAILED_OR_PENDING').optional().catch(undefined),
}

export const canvasCloudSearchSchema = z.object({
  ...taskLogSearch,
  customerId: optionalUuidSearch,
  // Each section reads only its own values: 客户管理 reads its tab, 'support' (客服会话, also a Webhook alert's reply
  // link, SUPPORT-CHAT-001), 'mails' (客户邮件) or 'guard' (内容拦截, a content guard alert's link), and, with a customerId, 'agent-statistics' (the customer detail tab); 经营大盘 reads
  // 'provider-balances'. Other sections' routes keep their own `tab` strings, so this one is a string too.
  tab: z.string().max(32).optional().catch(undefined),
  conversation: optionalUuidSearch,
  // 客服会话 › 失败提醒, the page a failure alert links to; only 'failures' is read.
  supportView: z.string().max(32).optional().catch(undefined),
  customerName: z.string().trim().min(1).max(191).optional().catch(undefined),
  orderId: optionalUuidSearch,
  pointLotId: optionalUuidSearch,
  orderNumber: z.string().trim().min(1).max(191).optional().catch(undefined),
  providerId: optionalUuidSearch,
  credentialGroupId: optionalUuidSearch,
  credentialGroupVersionId: optionalUuidSearch,
  modelId: optionalUuidSearch,
  publicationId: optionalUuidSearch,
  view: canvasViewSearch,
})

function isInvalidUuidSearchValue(value: unknown) {
  return value === invalidCanvasCloudUuidSearchValue
}

function withoutInvalidUuidSearchValues(
  search: z.output<typeof canvasCloudSearchSchema>
) {
  return Object.fromEntries(
    Object.entries(search).filter(
      ([, value]) => !isInvalidUuidSearchValue(value)
    )
  )
}

export const Route = createFileRoute('/_authenticated/canvas-cloud/$section')({
  beforeLoad: async ({ params, search }) => {
    let session
    try {
      session = await getCanvasSession()
    } catch (error) {
      if (isCanvasInviteRegistrationRequired(error)) return
      rejectCanvasRoute(error)
    }

    if (params.section === 'channels') {
      throw redirect({ to: '/404', replace: true })
    }
    if (session.principalType === 'CUSTOMER') {
      const legacyView = params.section === 'consumption' ? 'lots' : 'redeem'
      if (
        params.section === 'overview' ||
        params.section === 'recharge' ||
        params.section === 'consumption'
      ) {
        throw redirect({
          to: '/canvas-cloud/$section',
          params: { section: 'points' },
          search: {
            ...withoutInvalidUuidSearchValues(search),
            view: legacyView,
          },
          replace: true,
        })
      }
    }
    if (
      !isCanvasSectionAllowed(
        session.principalType,
        params.section,
        session.inviterStatus
      )
    ) {
      denyCanvasRoute()
    }
    if (params.section === 'agents' || params.section === 'invite-codes') {
      throw redirect({
        to: '/canvas-cloud/invitations',
        search: { tab: params.section === 'agents' ? 'inviters' : 'codes' },
        replace: true,
      })
    }
    if (params.section === 'execution') {
      throw redirect({
        to: '/canvas-cloud/$section',
        params: { section: 'runtime' },
        search: { view: 'execution' },
        replace: true,
      })
    }
    const legacyPricingSection =
      params.section === 'pricing' || params.section === 'catalog'
    if (!legacyPricingSection) {
      if (Object.values(search).some(isInvalidUuidSearchValue)) {
        throw redirect({
          to: '/canvas-cloud/$section',
          params: { section: params.section },
          search: withoutInvalidUuidSearchValues(search),
          replace: true,
        })
      }
      return
    }
    if (isInvalidUuidSearchValue(search.modelId)) {
      throw redirect({
        to: '/canvas-cloud/model-management',
        search: { legacyError: 'invalid-model' },
        replace: true,
      })
    }
    if (isInvalidUuidSearchValue(search.publicationId)) {
      throw redirect({
        to: '/canvas-cloud/model-management',
        search: { legacyError: 'invalid-publication' },
        replace: true,
      })
    }
    const modelId = z.string().uuid().safeParse(search.modelId)
    const publicationId = search.publicationId
      ? z.string().uuid().safeParse(search.publicationId)
      : undefined
    if (search.publicationId && !search.modelId) {
      throw redirect({
        to: '/canvas-cloud/model-management',
        search: { legacyError: 'missing-model' },
        replace: true,
      })
    }
    if (!modelId.success) {
      throw redirect({
        to: '/canvas-cloud/model-management',
        search: {},
        replace: true,
      })
    }
    throw redirect({
      to: '/canvas-cloud/model-management/$modelId/pricing',
      params: { modelId: modelId.data },
      search: publicationId?.success
        ? { tab: 'history', publicationId: publicationId.data }
        : {},
      replace: true,
    })
  },
  validateSearch: canvasCloudSearchSchema,
  errorComponent: CanvasRouteError,
  component: CanvasCloud,
})

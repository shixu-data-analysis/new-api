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
import { api } from '@/lib/api'

import type {
  ModelCatalogImportPlan,
  ModelCatalogImportPublicationRequest,
  ModelCatalogOverride,
  ModelCatalogImportSource,
  ModelCatalogPublication,
} from './generated/model-catalog-import'
import type {
  CanvasAdminWorkspace,
  CanvasAuditEventPage,
  CanvasAuditEventQuery,
  CanvasAdminTestingModel,
  CanvasAdminModelTag,
  CanvasCatalogMetrics,
  CanvasCatalogSnapshot,
  CanvasAdminRechargeCodePage,
  CanvasAdminRechargeCodeBatchItems,
  CanvasAdminRechargeCodeBatchItem,
  CanvasAdminRechargeCodeExactSearch,
  CanvasAdminRechargeCodeExactSearchPage,
  CanvasAdminRechargeCodeQuery,
  CanvasClientPresentation,
  CanvasClientPresentationPublicationRequest,
  CanvasSession,
  CanvasAdminProvisioningPrincipals,
  CanvasAdminProvisioningStatus,
  CanvasProvisionedAdministrator,
  CanvasIssuedRechargeCodes,
  CanvasAdminInviteCode,
  CanvasAdminInviteCodePage,
  CanvasAdminInviteCodeQuery,
  CanvasCreatedInviteCode,
  CanvasInviteCodeOptions,
  CanvasInviteCodeAvailability,
  CanvasInviteCodeExtensionPreview,
  CanvasAgentProfile,
  CanvasAdminAgentPage,
  CanvasAdminAgentQuery,
  CanvasAgentWorkspace,
  CanvasAgentInviteCodePage,
  CanvasAgentInviteCodeQuery,
  CanvasAgentCustomerPage,
  CanvasAgentCustomerQuery,
  CanvasAgentModelUsageRow,
  CanvasAdminAgentModelUsageRow,
  CanvasAgentModelPricePage,
  CanvasAdminAgentCustomerPage,
  CanvasAdminAgentCustomerQuery,
  CanvasAdminAgentStatistics,
  CanvasAdminPointLot,
  CanvasAdminRechargeOrder,
  CanvasAdminCustomerPage,
  CanvasAdminCustomer,
  CanvasAdminCustomerTask,
  CanvasAdminTaskLog,
  CanvasAdminTaskLogQuery,
  CanvasAdminTaskInputAsset,
  CanvasAdminResultRecoveryCharge,
  CanvasAdminTaskRecordDetail,
  CanvasTaskLogOptions,
  CanvasAdminTaskPointRecord,
  CanvasAdminAnnouncement,
  CanvasAdminAnnouncementQuery,
  CanvasAdminModelNewsList,
  CanvasAnnouncementInput,
  CanvasAnnouncementRetention,
  CanvasAnnouncementTag,
  CanvasCustomerPointSummary,
  CanvasCustomerRechargeRedemption,
  CanvasRechargeCodeRedemptionResult,
  CanvasRechargeTiers,
  CanvasRechargeTiersSettings,
  CanvasRechargeTiersSettingsInput,
  CanvasMaintenanceNoticeSettings,
  CanvasMaintenanceNoticeSettingsInput,
  CanvasCustomerTask,
  CanvasTaskAssetDownload,
  CanvasPage,
  CanvasPointLedgerItem,
  CanvasOrderPointReturn,
  CanvasOrderPointReturnPreview,
  CanvasOrderPointReturnRecord,
  CanvasRuntimeConfiguration,
  CanvasProviderConfiguration,
  CanvasProviderCredentialGroupChange,
  CanvasProviderConfigurationQuery,
  CanvasModelPricingHistory,
  CanvasModelPricingDetail,
  CanvasModelPricingPreview,
  CanvasModelPricingPublication,
  CanvasModelPricingPublicationResult,
  CanvasModelPricingCnyScope,
  CanvasModelPricingCnyCalculation,
  CanvasModelPricingCnyCalculationIdentity,
  CanvasModelPricingWorkspace,
  CanvasModelMonitoringControlResult,
  CanvasModelMonitoringFailures,
  CanvasModelUsage,
  CanvasModelUsageQuery,
  CanvasModelMonitoringOverview,
  CanvasModelMonitoringOverviewQuery,
  CanvasS3DriverConfig,
  CanvasAdminSupportConversation,
  CanvasAdminSupportConversationQuery,
  CanvasAdminSupportMessage,
  CanvasAdminSupportMessages,
  CanvasSupportAttachmentIssued,
  CanvasSupportFailureAlerts,
  CanvasSupportSettings,
  CanvasSupportSettingsInput,
  CanvasIssuedUpload,
  CanvasNotificationSettings,
  CanvasNotificationSettingsInput,
  CanvasNotificationTest,
} from './types'

const webBase = '/canvas-api/v1/web'

function expectedCanvasTaskAssetPath(taskId: string, assetId: string): string {
  return `/v1/tasks/${taskId}/assets/${assetId}`
}

function assertCanvasTaskAssetPath(
  path: string,
  taskId: string,
  assetId: string,
  download: boolean
): void {
  const expected = `${expectedCanvasTaskAssetPath(taskId, assetId)}${download ? '/download' : ''}`
  if (path !== expected) throw new Error('Unexpected Canvas task asset path')
}

interface TopupLinkResponse {
  success?: boolean
  data?: { canvas_recharge_purchase_url?: unknown }
}

export function normalizeCanvasRechargePurchaseLink(
  value: unknown
): string | null {
  if (typeof value !== 'string') return null
  const link = value.trim()
  if (!link) return null

  for (const character of link) {
    const codePoint = character.codePointAt(0)
    if (
      character === '\\' ||
      codePoint === undefined ||
      codePoint <= 0x1f ||
      codePoint === 0x7f
    ) {
      return null
    }
  }
  if (link.startsWith('/') && !link.startsWith('//')) return link

  try {
    const url = new URL(link)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    if (url.username || url.password) return null
    return link
  } catch {
    return null
  }
}

export async function getCanvasSession(): Promise<CanvasSession> {
  return (
    await api.get<CanvasSession>(`${webBase}/session`, {
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasAdminProvisioningStatus(
  signal?: AbortSignal
): Promise<CanvasAdminProvisioningStatus> {
  return (
    await api.get<CanvasAdminProvisioningStatus>(
      `${webBase}/root/admin-provisioning/status`,
      { signal, skipErrorHandler: true }
    )
  ).data
}

export async function getCanvasAdminProvisioningPrincipals(
  signal?: AbortSignal
): Promise<CanvasAdminProvisioningPrincipals> {
  return (
    await api.get<CanvasAdminProvisioningPrincipals>(
      `${webBase}/root/admin-provisioning/principals`,
      { signal, skipErrorHandler: true }
    )
  ).data
}

export async function bootstrapCanvasSuperAdmin(): Promise<CanvasProvisionedAdministrator> {
  return (
    await api.post<CanvasProvisionedAdministrator>(
      `${webBase}/root/admin-provisioning/bootstrap`,
      { confirmed: true },
      { skipErrorHandler: true }
    )
  ).data
}

export async function grantCanvasPlatformAdmin(
  username: string
): Promise<CanvasProvisionedAdministrator> {
  return (
    await api.post<CanvasProvisionedAdministrator>(
      `${webBase}/root/admin-provisioning/platform-admins`,
      { username, confirmed: true },
      { skipErrorHandler: true }
    )
  ).data
}

export function isCanvasInviteRegistrationRequired(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return false
  }
  const response = (
    error as { response?: { status?: unknown; data?: { code?: unknown } } }
  ).response
  return (
    response?.status === 403 &&
    response.data?.code === 'INVITE_REGISTRATION_REQUIRED'
  )
}

// A verified identity without Canvas access. INVITE_REGISTRATION_REQUIRED is also a 403, so callers that offer
// activation check it first. A 401 never means this: the shared client has already refreshed it, leaving for
// sign-in when the session is gone, and one that still arrives is a refresh that could not finish.
export function isCanvasAccessForbidden(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return false
  }
  return (error as { response?: { status?: unknown } }).response?.status === 403
}

export async function getCanvasCustomerPointSummary(
  signal?: AbortSignal
): Promise<CanvasCustomerPointSummary> {
  return (
    await api.get<CanvasCustomerPointSummary>(
      `${webBase}/customer/point-summary`,
      {
        signal,
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasCustomerRechargeRedemptions(
  query: {
    rechargeOrderNumber?: string
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
    sortOrder?: 'asc' | 'desc'
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasCustomerRechargeRedemption>> {
  return (
    await api.get(`${webBase}/customer/recharge-redemptions`, {
      params: { page: 1, pageSize: 20, sortOrder: 'desc', ...query },
      signal,
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasCustomerTasks(
  query: {
    taskId?: string
    model?: string
    derivedExecutionStatus?: string
    settlementProgress?: 'PENDING' | 'PROCESSING' | 'COMPLETED'
    from?: string
    to?: string
    sortBy?: 'taskId' | 'model' | 'derivedExecutionStatus' | 'acceptedAt'
    sortOrder?: 'asc' | 'desc'
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasCustomerTask>> {
  return (
    await api.get(`${webBase}/customer/tasks`, {
      params: {
        sortBy: 'acceptedAt',
        sortOrder: 'desc',
        page: 1,
        pageSize: 20,
        ...query,
      },
      signal,
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasTaskAssetDownload(
  downloadPath: string,
  taskId: string,
  assetId: string
): Promise<CanvasTaskAssetDownload> {
  assertCanvasTaskAssetPath(downloadPath, taskId, assetId, true)
  return (
    await api.get<CanvasTaskAssetDownload>(`/canvas-api${downloadPath}`, {
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasTaskAssetBlob(
  assetPath: string,
  taskId: string,
  assetId: string
): Promise<Blob> {
  assertCanvasTaskAssetPath(assetPath, taskId, assetId, false)
  return (
    await api.get<Blob>(`/canvas-api${assetPath}`, {
      responseType: 'blob',
      skipErrorHandler: true,
    })
  ).data
}

/** The visible models with their category icons, colors, descriptions, orders and defaults, computed once by Cloud. */
export async function getCanvasCatalogSnapshot(): Promise<CanvasCatalogSnapshot> {
  return (
    await api.get<CanvasCatalogSnapshot>('/canvas-api/v1/catalog/snapshot')
  ).data
}

/** The model center's success rates; a failure only leaves the cards without them, so it raises no error notice. */
export async function getCanvasCatalogMetrics(): Promise<CanvasCatalogMetrics> {
  return (
    await api.get<CanvasCatalogMetrics>('/canvas-api/v1/catalog/metrics', {
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasRechargePurchaseLink(): Promise<string | null> {
  // A link that fails to load hides the purchase entry; the customer gets no raw error for it.
  const response = (
    await api.get<TopupLinkResponse>('/api/user/topup/info', {
      skipErrorHandler: true,
    })
  ).data
  if (response.success !== true) return null
  return normalizeCanvasRechargePurchaseLink(
    response.data?.canvas_recharge_purchase_url
  )
}

/** 充值档位 above the recharge code field; Cloud computes the points. */
export async function getCanvasRechargeTiers(): Promise<CanvasRechargeTiers> {
  return (
    // Tiers that fail to load fall back to the single purchase link; the customer gets no raw error for them.
    (
      await api.get<CanvasRechargeTiers>('/canvas-api/v1/recharge-tiers', {
        skipErrorHandler: true,
      })
    ).data
  )
}

export const rechargeTiersQueryKeys = {
  customer: ['canvas-cloud', 'recharge-tiers'] as const,
}

export async function getCanvasAdminRechargeTiers(): Promise<CanvasRechargeTiersSettings> {
  return (
    // The settings button says itself that loading failed.
    (
      await api.get<CanvasRechargeTiersSettings>(
        `${webBase}/admin/recharge-tiers`,
        { skipErrorHandler: true }
      )
    ).data
  )
}

export async function setCanvasAdminRechargeTiers(
  input: CanvasRechargeTiersSettingsInput
): Promise<CanvasRechargeTiersSettings> {
  return (
    await api.put<CanvasRechargeTiersSettings>(
      `${webBase}/admin/recharge-tiers`,
      input,
      { skipErrorHandler: true }
    )
  ).data
}

export const maintenanceNoticeQueryKeys = {
  admin: ['canvas-cloud', 'admin', 'maintenance-notice'] as const,
}

/** 运营 › 系统公告 › 维护预告 (MAINTENANCE-NOTICE-001). */
export async function getCanvasAdminMaintenanceNotice(
  signal?: AbortSignal
): Promise<CanvasMaintenanceNoticeSettings> {
  return (
    await api.get<CanvasMaintenanceNoticeSettings>(
      `${webBase}/admin/maintenance-notice`,
      { signal }
    )
  ).data
}

export async function setCanvasAdminMaintenanceNotice(
  input: CanvasMaintenanceNoticeSettingsInput
): Promise<CanvasMaintenanceNoticeSettings> {
  return (
    // The tab names the refused field itself.
    (
      await api.put<CanvasMaintenanceNoticeSettings>(
        `${webBase}/admin/maintenance-notice`,
        input,
        { skipErrorHandler: true }
      )
    ).data
  )
}

export async function getCanvasAdminWorkspace(): Promise<CanvasAdminWorkspace> {
  return (await api.get<CanvasAdminWorkspace>(`${webBase}/admin/workspace`))
    .data
}

export async function getCanvasAuditEvents(
  query: CanvasAuditEventQuery,
  signal?: AbortSignal
): Promise<CanvasAuditEventPage> {
  return (
    await api.get<CanvasAuditEventPage>(`${webBase}/admin/audit-events`, {
      params: query,
      signal,
    })
  ).data
}

export const modelNewsQueryKeys = {
  all: ['canvas-cloud', 'admin', 'model-news'] as const,
}

export async function getCanvasAdminModelNews(
  query: { page: number; pageSize: number },
  signal?: AbortSignal
): Promise<CanvasAdminModelNewsList> {
  return (
    await api.get<CanvasAdminModelNewsList>(`${webBase}/admin/model-news`, {
      params: query,
      signal,
    })
  ).data
}

/** 上新提示: whether the detections after it record new models and specs as news. */
export async function setCanvasModelNewsSettings(settings: {
  announceNewModels: boolean
}): Promise<{ announceNewModels: boolean }> {
  return (
    await api.put<{ announceNewModels: boolean }>(
      `${webBase}/admin/model-news/settings`,
      settings,
      { skipErrorHandler: true }
    )
  ).data
}

/** Turns a model's news off for customers, past and future, or back on. */
export async function setCanvasModelNewsSuppressed(
  modelKey: string,
  suppressed: boolean
): Promise<{ modelKey: string; suppressed: boolean }> {
  return (
    await api.put<{ modelKey: string; suppressed: boolean }>(
      `${webBase}/admin/model-news/suppressions/${encodeURIComponent(modelKey)}`,
      { suppressed },
      { skipErrorHandler: true }
    )
  ).data
}

export const announcementQueryKeys = {
  all: ['canvas-cloud', 'admin', 'announcements'] as const,
  tags: ['canvas-cloud', 'admin', 'announcement-tags'] as const,
  retention: ['canvas-cloud', 'admin', 'announcement-retention'] as const,
}

export async function getCanvasAdminAnnouncements(
  query: CanvasAdminAnnouncementQuery,
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminAnnouncement>> {
  return (
    await api.get<CanvasPage<CanvasAdminAnnouncement>>(
      `${webBase}/admin/announcements`,
      { params: query, signal }
    )
  ).data
}

/** The caller keeps the idempotency key of one publish attempt so a retry replays it. */
export async function createCanvasAdminAnnouncement(request: {
  input: CanvasAnnouncementInput & { publishAt: string | null }
  idempotencyKey: string
}): Promise<CanvasAdminAnnouncement> {
  return (
    await api.post<CanvasAdminAnnouncement>(
      `${webBase}/admin/announcements`,
      request.input,
      {
        headers: { 'Idempotency-Key': request.idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function updateCanvasAdminAnnouncement(
  id: string,
  input: CanvasAnnouncementInput
): Promise<CanvasAdminAnnouncement> {
  return (
    await api.patch<CanvasAdminAnnouncement>(
      `${webBase}/admin/announcements/${encodeURIComponent(id)}`,
      input,
      { skipErrorHandler: true }
    )
  ).data
}

export async function deleteCanvasAdminAnnouncements(
  ids: string[]
): Promise<{ deleted: number }> {
  return (
    await api.post<{ deleted: number }>(
      `${webBase}/admin/announcements/deletion`,
      { ids, confirmed: true }
    )
  ).data
}

export async function getCanvasAnnouncementTags(): Promise<{
  items: CanvasAnnouncementTag[]
}> {
  return (
    await api.get<{ items: CanvasAnnouncementTag[] }>(
      `${webBase}/admin/announcement-tags`
    )
  ).data
}

export async function replaceCanvasAnnouncementTags(
  tags: Array<Omit<CanvasAnnouncementTag, 'id'> & { id?: string }>
): Promise<{ items: CanvasAnnouncementTag[] }> {
  return (
    await api.put<{ items: CanvasAnnouncementTag[] }>(
      `${webBase}/admin/announcement-tags`,
      { tags },
      { skipErrorHandler: true }
    )
  ).data
}

export async function getCanvasAnnouncementRetention(): Promise<CanvasAnnouncementRetention> {
  return (
    await api.get<CanvasAnnouncementRetention>(
      `${webBase}/admin/announcement-retention`
    )
  ).data
}

export async function setCanvasAnnouncementRetention(
  input: Pick<
    CanvasAnnouncementRetention,
    'visibleDays' | 'deleteAfterOfflineDays'
  >
): Promise<CanvasAnnouncementRetention> {
  return (
    await api.put<CanvasAnnouncementRetention>(
      `${webBase}/admin/announcement-retention`,
      input
    )
  ).data
}

export async function getCanvasAdminTaskLogs(
  query: CanvasAdminTaskLogQuery,
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminTaskLog>> {
  return (
    await api.get<CanvasPage<CanvasAdminTaskLog>>(
      `${webBase}/admin/task-logs`,
      { params: query, signal }
    )
  ).data
}

export async function getCanvasModelMonitoringOverview(
  query: CanvasModelMonitoringOverviewQuery,
  signal?: AbortSignal
): Promise<CanvasModelMonitoringOverview> {
  return (
    await api.get<CanvasModelMonitoringOverview>(
      `${webBase}/admin/model-monitoring`,
      { params: query, signal, skipErrorHandler: true }
    )
  ).data
}

export async function getCanvasModelMonitoringFailures(
  modelKey: string,
  range: { from: string; to: string },
  signal?: AbortSignal
): Promise<CanvasModelMonitoringFailures> {
  return (
    await api.get<CanvasModelMonitoringFailures>(
      `${webBase}/admin/model-monitoring/models/${encodeURIComponent(modelKey)}/failures`,
      { params: range, signal, skipErrorHandler: true }
    )
  ).data
}

export async function getCanvasModelUsage(
  query: CanvasModelUsageQuery,
  signal?: AbortSignal
): Promise<CanvasModelUsage> {
  return (
    await api.get<CanvasModelUsage>(`${webBase}/admin/model-usage`, {
      params: query,
      signal,
      skipErrorHandler: true,
    })
  ).data
}

export async function controlCanvasLogicalModel(
  modelKey: string,
  input: {
    enabled: boolean
    expectedVersion: number
    reasonCode: string
    note: string
    confirmed: true
  }
): Promise<CanvasModelMonitoringControlResult> {
  return (
    await api.post<CanvasModelMonitoringControlResult>(
      `${webBase}/admin/model-monitoring/models/${encodeURIComponent(modelKey)}/control`,
      input,
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-model-control') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasTaskLogOptions(
  signal?: AbortSignal
): Promise<CanvasTaskLogOptions> {
  return (
    await api.get<CanvasTaskLogOptions>(`${webBase}/admin/task-log-options`, {
      signal,
    })
  ).data
}

export async function getCanvasAdminTaskRecord(
  taskId: string,
  signal?: AbortSignal
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.get<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}`,
      { signal, skipErrorHandler: true }
    )
  ).data
}

export interface CanvasAdminTaskInputDownload {
  url: string
  expiresAt: string
  inputIndex: number
  inputRole: string
  mediaType: CanvasAdminTaskInputAsset['mediaType']
  mimeType: string
  sizeBytes: string
  sha256: string
}

function assertCanvasAdminTaskInputPath(
  path: string,
  taskId: string,
  assetId: string,
  suffix: 'download' | 'content'
) {
  const expected = `/v1/web/admin/tasks/${encodeURIComponent(taskId)}/inputs/${encodeURIComponent(assetId)}/${suffix}`
  if (path !== expected) throw new Error('Task input asset path is invalid')
}

export async function getCanvasAdminTaskInputDownload(
  downloadPath: string,
  taskId: string,
  assetId: string
): Promise<CanvasAdminTaskInputDownload> {
  assertCanvasAdminTaskInputPath(downloadPath, taskId, assetId, 'download')
  return (
    await api.get<CanvasAdminTaskInputDownload>(`/canvas-api${downloadPath}`, {
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasAdminTaskInputBlob(
  contentPath: string,
  taskId: string,
  assetId: string
): Promise<Blob> {
  assertCanvasAdminTaskInputPath(contentPath, taskId, assetId, 'content')
  return (
    await api.get<Blob>(`/canvas-api${contentPath}`, {
      responseType: 'blob',
      skipErrorHandler: true,
    })
  ).data
}

export async function getCanvasTaskPointLedger(
  taskId: string,
  query: {
    page: number
    pageSize: 10 | 20 | 30 | 40 | 50 | 100
  },
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminTaskPointRecord>> {
  return (
    await api.get<CanvasPage<CanvasAdminTaskPointRecord>>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/point-ledger`,
      { params: query, signal, skipErrorHandler: true }
    )
  ).data
}

/** TASK-RESULT-RECOVER-001: what delivering these results would charge; nothing is changed. */
export async function getCanvasTaskRecoveryCharge(
  taskId: string,
  input: { outputIndices: number[]; billedSeconds?: string; queryId?: string },
  signal?: AbortSignal
): Promise<CanvasAdminResultRecoveryCharge> {
  return (
    await api.get<CanvasAdminResultRecoveryCharge>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/result-recovery-charge`,
      {
        params: { ...input, outputIndices: input.outputIndices.join(',') },
        signal,
        skipErrorHandler: true,
      }
    )
  ).data
}

/** Asks the executor to look up results at the provider by upstream task ID; no result and no points change. */
export async function requestCanvasTaskRecoveryQuery(
  taskId: string,
  items: Array<{ outputIndex: number; upstreamTaskId: string }>,
  requestKey = idempotencyKey('web-task-result-recovery-query')
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.post<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/result-recovery-queries`,
      { items },
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

/** Asks where to upload one result file; the upload alone changes nothing about the task. */
export async function issueCanvasTaskRecoveryUpload(
  taskId: string,
  file: { fileName: string; sizeBytes: number; sha256: string; md5: string },
  requestKey = idempotencyKey('web-task-result-recovery-upload')
): Promise<{ fileId: string; upload: CanvasIssuedUpload }> {
  return (
    await api.post<{ fileId: string; upload: CanvasIssuedUpload }>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/result-recovery-uploads`,
      file,
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

/** Where the results of a recovery come from. */
export type CanvasTaskResultRecoverySource =
  | {
      method: 'LINK'
      items: Array<{ outputIndex: number; url: string }>
      billedSeconds?: string
    }
  | { method: 'UPSTREAM_ID'; queryId: string; outputIndices: number[] }
  | {
      method: 'UPLOAD'
      items: Array<{ outputIndex: number; fileId: string }>
      billedSeconds?: string
    }

/** Asks the executor to deliver results and settle them for `points`, all of them or none. */
export async function requestCanvasTaskResultRecovery(
  taskId: string,
  input: CanvasTaskResultRecoverySource & {
    calculatedPoints: string | null
    points: string
    reason?: string
  },
  requestKey = idempotencyKey('web-task-result-recovery')
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.post<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/result-recoveries`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

/** OUTPUT-DOWNLOAD-RETRY-001: asks the executor to fetch a released result again from the API provider, free of charge. */
export async function requestCanvasTaskOutputRefetch(
  taskId: string,
  outputIndex: number,
  input: { reason?: string },
  requestKey = idempotencyKey('web-task-output-refetch')
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.post<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/outputs/${outputIndex}/refetch`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function releaseCanvasTaskFrozenPoints(
  taskId: string,
  input: { upstreamFailureConfirmed: boolean; reason: string },
  requestKey = idempotencyKey('web-task-early-release')
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.post<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/release-frozen-points`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function settleCanvasTaskProviderCost(
  taskId: string,
  input: { callId: string | null; amountRmb: string; reason?: string },
  requestKey = idempotencyKey('web-task-cost-settlement')
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.post<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/provider-cost-settlements`,
      input,
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function revokeCanvasTaskProviderCostSettlement(
  taskId: string,
  providerCostId: string,
  input: { reason?: string },
  requestKey = idempotencyKey('web-task-cost-settlement-revoke')
): Promise<CanvasAdminTaskRecordDetail> {
  return (
    await api.post<CanvasAdminTaskRecordDetail>(
      `${webBase}/admin/tasks/${encodeURIComponent(taskId)}/provider-cost-settlements/${encodeURIComponent(providerCostId)}/revoke`,
      input,
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

/** @deprecated Kept for callers outside the UAT-018 task-details slice. */

export async function getCanvasAdminTestingModels(): Promise<
  CanvasAdminTestingModel[]
> {
  return (
    await api.get<CanvasAdminTestingModel[]>(`${webBase}/admin/testing-models`)
  ).data
}

export async function getCanvasModelPricingWorkspace(): Promise<CanvasModelPricingWorkspace> {
  return (await api.get(`${webBase}/admin/model-pricing/models`)).data
}

export async function getCanvasModelPricingModel(
  modelId: string
): Promise<CanvasModelPricingDetail> {
  return (await api.get(`${webBase}/admin/model-pricing/models/${modelId}`))
    .data
}

export async function getCanvasModelPricingPublication(
  publicationId: string
): Promise<CanvasModelPricingPublication> {
  return (
    await api.get(
      `${webBase}/admin/model-pricing/publications/${publicationId}`
    )
  ).data
}

export async function previewCanvasModelPricing(input: {
  customerModelId: string
  billingUnit: import('./types').CanvasBillingUnit
  inputMode: 'CNY'
  calculationIdentity: CanvasModelPricingCnyCalculationIdentity
  effectiveMode: 'IMMEDIATE' | 'SCHEDULED'
  effectiveAt?: string
  decisionSummary?: string
  inputSurcharge?: import('./types').CanvasInputSurchargeSetting | null
  scopes: CanvasModelPricingCnyScope[]
}): Promise<CanvasModelPricingPreview> {
  return (
    await api.post(`${webBase}/admin/model-pricing/previews`, input, {
      skipErrorHandler: true,
    })
  ).data
}

export async function calculateCanvasModelPricingCny(input: {
  customerModelId: string
  billingUnit: import('./types').CanvasBillingUnit
  inputSurcharge?: import('./types').CanvasInputSurchargeSetting | null
  scopes: CanvasModelPricingCnyScope[]
}): Promise<CanvasModelPricingCnyCalculation> {
  return (
    await api.post(`${webBase}/admin/model-pricing/cny-calculations`, input, {
      skipErrorHandler: true,
    })
  ).data
}

export async function publishCanvasModelPricing(
  previewId: string,
  publishIdempotencyKey: string
): Promise<CanvasModelPricingPublicationResult> {
  return (
    await api.post(
      `${webBase}/admin/model-pricing/publications`,
      { previewId, confirmed: true },
      {
        headers: { 'Idempotency-Key': publishIdempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasModelPricingHistory(
  modelId: string,
  query: {
    page: number
    pageSize: number
    search?: string
    sortBy?: 'effectiveAt'
    sortDirection?: 'asc' | 'desc'
    combinationId?: string
    priceGroupId?: string
    change?:
      | 'INITIAL'
      | 'COST'
      | 'PRICE'
      | 'COST_AND_PRICE'
      | 'UNIT'
      | 'SURCHARGE'
    status?:
      | 'SCHEDULED'
      | 'CANCELLED'
      | 'CURRENT'
      | 'PARTIALLY_CURRENT'
      | 'SUPERSEDED'
    from?: string
    to?: string
  }
): Promise<CanvasModelPricingHistory> {
  return (
    await api.get(`${webBase}/admin/model-pricing/models/${modelId}/history`, {
      params: query,
    })
  ).data
}

/** Cancels the whole schedule, or only the given pricing scopes of it. */
export async function cancelCanvasModelPricingSchedule(
  publicationId: string,
  parameterCombinationIds?: string[]
): Promise<CanvasModelPricingPublicationResult> {
  return (
    await api.post(
      `${webBase}/admin/model-pricing/publications/${publicationId}/cancel-schedule`,
      {
        confirmed: true,
        ...(parameterCombinationIds ? { parameterCombinationIds } : {}),
      },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-model-pricing-cancel'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAdminRechargeCodes(
  query: CanvasAdminRechargeCodeQuery,
  signal?: AbortSignal
): Promise<CanvasAdminRechargeCodePage> {
  return (
    await api.get<CanvasAdminRechargeCodePage>(
      `${webBase}/admin/recharge-codes`,
      {
        params: query,
        signal,
      }
    )
  ).data
}

export async function searchCanvasAdminRechargeCodeBatch(
  input: CanvasAdminRechargeCodeExactSearch,
  signal?: AbortSignal
): Promise<CanvasAdminRechargeCodeExactSearchPage> {
  return (
    await api.post<CanvasAdminRechargeCodeExactSearchPage>(
      `${webBase}/admin/recharge-code-batch-searches`,
      input,
      { signal, skipErrorHandler: true }
    )
  ).data
}

export async function issueCanvasAdminRechargeCodes(input: {
  promotionVersionId?: string
  remark?: string
  amountMinor: string
  count: number
  idempotencyKey?: string
}): Promise<CanvasIssuedRechargeCodes> {
  const { idempotencyKey: requestKey, ...body } = input
  return (
    await api.post<CanvasIssuedRechargeCodes>(
      `${webBase}/admin/recharge-codes`,
      body,
      {
        headers: {
          'Idempotency-Key': requestKey ?? idempotencyKey('web-issue-code'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function downloadCanvasUnusedRechargeCodes(batchId: string) {
  const response = await api.post<string>(
    `${webBase}/admin/recharge-code-batches/${encodeURIComponent(batchId)}/unused-downloads`,
    undefined,
    {
      headers: { 'Idempotency-Key': idempotencyKey('web-recharge-download') },
      responseType: 'text',
      skipErrorHandler: true,
    }
  )
  return {
    content: response.data,
    downloadCount: Number(response.headers['x-canvas-download-count'] ?? 0),
  }
}

export async function getCanvasAdminRechargeCodeBatchItems(
  batchId: string,
  status?: CanvasAdminRechargeCodeBatchItem['status'],
  signal?: AbortSignal
): Promise<CanvasAdminRechargeCodeBatchItems> {
  return (
    await api.get<CanvasAdminRechargeCodeBatchItems>(
      `${webBase}/admin/recharge-code-batches/${encodeURIComponent(batchId)}/codes`,
      {
        params: status ? { status } : undefined,
        signal,
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function activateCanvasInvite(code: string): Promise<{
  status: 'CONSUMED'
  customerId: string
  bonusPoints: string
}> {
  return (
    await api.post(
      `${webBase}/invite-registration`,
      { code },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-invite-activate') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAdminInviteCodes(
  query: CanvasAdminInviteCodeQuery,
  signal?: AbortSignal
): Promise<CanvasAdminInviteCodePage> {
  return (
    await api.get<CanvasAdminInviteCodePage>(`${webBase}/admin/invite-codes`, {
      params: query,
      signal,
    })
  ).data
}

export async function getCanvasAdminInviteCode(
  id: string
): Promise<CanvasAdminInviteCode> {
  return (
    await api.get<CanvasAdminInviteCode>(
      `${webBase}/admin/invite-codes/${id}`,
      { skipErrorHandler: true }
    )
  ).data
}

export async function searchCanvasAdminInviteCodes(
  input: { code: string } & Partial<CanvasAdminInviteCodeQuery>,
  signal?: AbortSignal
): Promise<CanvasAdminInviteCodePage> {
  return (
    await api.post<CanvasAdminInviteCodePage>(
      `${webBase}/admin/invite-code-searches`,
      input,
      { signal }
    )
  ).data
}

export async function exportCanvasAdminInviteCodes(
  query: Omit<CanvasAdminInviteCodeQuery, 'page' | 'pageSize'>
): Promise<Blob> {
  return (
    await api.get<Blob>(`${webBase}/admin/invite-codes/export`, {
      params: query,
      responseType: 'blob',
    })
  ).data
}

export async function getCanvasInviteCodeOptions(): Promise<CanvasInviteCodeOptions> {
  return (await api.get(`${webBase}/admin/invite-code-options`)).data
}

export async function createCanvasAdminInviteCode(input: {
  codeMode: 'GENERATED' | 'CUSTOM'
  code?: string
  maxRegistrations: string
  validFrom: string
  expiresAt: string
  priceGroupId: string
  initialBonusPoints: string | null
  initialBonusTtlDays: number | null
  promotionVersionId: string | null
  referralSource: string | null
  referralPrincipalId: string | null
  idempotencyKey?: string
}): Promise<CanvasCreatedInviteCode> {
  const { idempotencyKey: requestKey, ...body } = input
  return (
    await api.post(
      `${webBase}/admin/invite-codes`,
      { ...body, confirmed: true },
      {
        headers: {
          'Idempotency-Key': requestKey ?? idempotencyKey('web-invite-create'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function checkCanvasInviteCodeAvailability(
  code: string,
  signal?: AbortSignal
): Promise<CanvasInviteCodeAvailability> {
  return (
    await api.post<CanvasInviteCodeAvailability>(
      `${webBase}/admin/invite-codes/availability`,
      { code },
      { signal, skipErrorHandler: true }
    )
  ).data
}

export async function previewCanvasInviteCodeExtension(input: {
  id: string
  expectedExpiresAt: string
  newExpiresAt: string
}): Promise<CanvasInviteCodeExtensionPreview> {
  return (
    await api.post<CanvasInviteCodeExtensionPreview>(
      `${webBase}/admin/invite-codes/${input.id}/extend/preview`,
      {
        expectedExpiresAt: input.expectedExpiresAt,
        newExpiresAt: input.newExpiresAt,
      },
      { skipErrorHandler: true }
    )
  ).data
}

export async function extendCanvasAdminInviteCode(input: {
  id: string
  expectedExpiresAt: string
  newExpiresAt: string
  reason?: string
  confirmed: true
  idempotencyKey?: string
}): Promise<CanvasAdminInviteCode> {
  return (
    await api.post<CanvasAdminInviteCode>(
      `${webBase}/admin/invite-codes/${input.id}/extend`,
      {
        expectedExpiresAt: input.expectedExpiresAt,
        newExpiresAt: input.newExpiresAt,
        reason: input.reason ?? null,
        confirmed: true,
      },
      {
        headers: {
          'Idempotency-Key':
            input.idempotencyKey ?? idempotencyKey('web-invite-extend'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function expandCanvasAdminInviteCodeCapacity(input: {
  id: string
  expectedMaxRegistrations: string
  additionalRegistrations: string
  confirmed: true
  idempotencyKey?: string
}): Promise<CanvasAdminInviteCode> {
  return (
    await api.post<CanvasAdminInviteCode>(
      `${webBase}/admin/invite-codes/${input.id}/expand-capacity`,
      {
        expectedMaxRegistrations: input.expectedMaxRegistrations,
        additionalRegistrations: input.additionalRegistrations,
        confirmed: true,
      },
      {
        headers: {
          'Idempotency-Key':
            input.idempotencyKey ?? idempotencyKey('web-invite-expand'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function revealCanvasCode(
  kind: 'admin-invite' | 'agent-invite' | 'admin-recharge',
  id: string,
  action: 'DISPLAY' | 'COPY'
): Promise<{ code: string }> {
  let path = `admin/recharge-codes/${id}`
  if (kind === 'admin-invite') path = `admin/invite-codes/${id}`
  if (kind === 'agent-invite') path = `agent/invite-codes/${id}`
  return (
    await api.post(
      `${webBase}/${path}/reveal`,
      { action, confirmed: true },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-reveal-code') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAgents(
  query: CanvasAdminAgentQuery,
  signal?: AbortSignal
): Promise<CanvasAdminAgentPage> {
  return (
    await api.get<CanvasAdminAgentPage>(`${webBase}/admin/agents`, {
      params: query,
      signal,
    })
  ).data
}

export async function provisionCanvasAgent(input: {
  username: string
  status: 'ACTIVE'
  reason: string
  idempotencyKey?: string
}): Promise<CanvasAgentProfile> {
  const { idempotencyKey: requestKey, ...body } = input
  return (
    await api.post(
      `${webBase}/admin/agents`,
      { ...body, confirmed: true },
      {
        headers: {
          'Idempotency-Key': requestKey ?? idempotencyKey('web-agent-create'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAgentWorkspace(): Promise<CanvasAgentWorkspace> {
  return (await api.get(`${webBase}/agent/workspace`)).data
}

export async function getCanvasAgentInviteCodes(
  query: CanvasAgentInviteCodeQuery,
  signal?: AbortSignal
): Promise<CanvasAgentInviteCodePage> {
  return (
    await api.get<CanvasAgentInviteCodePage>(`${webBase}/agent/invite-codes`, {
      params: query,
      signal,
    })
  ).data
}

export async function searchCanvasAgentInviteCodes(
  input: {
    code: string
    status?: CanvasAgentInviteCodeQuery['status']
    priceGroupId?: string
    page?: number
    pageSize?: CanvasAgentInviteCodeQuery['pageSize']
    sortBy?: CanvasAgentInviteCodeQuery['sortBy']
    sortOrder?: CanvasAgentInviteCodeQuery['sortOrder']
  },
  signal?: AbortSignal
): Promise<CanvasAgentInviteCodePage> {
  return (
    await api.post<CanvasAgentInviteCodePage>(
      `${webBase}/agent/invite-code-searches`,
      input,
      { signal }
    )
  ).data
}

export async function getCanvasAgentCustomers(
  query: CanvasAgentCustomerQuery,
  signal?: AbortSignal
): Promise<CanvasAgentCustomerPage> {
  return (
    await api.get<CanvasAgentCustomerPage>(`${webBase}/agent/customers`, {
      params: query,
      signal,
    })
  ).data
}

export async function getCanvasAgentModelPrices(
  query: {
    capability?: string
    tagId?: string
    search?: string
    page: number
    pageSize: 10 | 20 | 30 | 40 | 50 | 100
  },
  signal?: AbortSignal
): Promise<CanvasAgentModelPricePage> {
  return (
    await api.get<CanvasAgentModelPricePage>(`${webBase}/agent/model-prices`, {
      params: query,
      signal,
    })
  ).data
}

export async function getCanvasAdminAgentModelPrices(
  customerId: string,
  query: {
    capability?: string
    tagId?: string
    search?: string
    page: number
    pageSize: 10 | 20 | 30 | 40 | 50 | 100
  },
  signal?: AbortSignal
): Promise<CanvasAgentModelPricePage> {
  return (
    await api.get<CanvasAgentModelPricePage>(
      `${webBase}/admin/customers/${customerId}/agent-model-prices`,
      { params: query, signal }
    )
  ).data
}

export async function getCanvasAgentCustomerModelUsage(
  customerId: string,
  query: { page: number; pageSize: 10 | 20 | 30 | 40 | 50 | 100 },
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAgentModelUsageRow>> {
  return (
    await api.get<CanvasPage<CanvasAgentModelUsageRow>>(
      `${webBase}/agent/customers/${customerId}/model-usage`,
      { params: query, signal }
    )
  ).data
}

export async function getCanvasAdminAgentStatistics(
  customerId: string,
  signal?: AbortSignal
): Promise<CanvasAdminAgentStatistics> {
  return (
    await api.get<CanvasAdminAgentStatistics>(
      `${webBase}/admin/customers/${customerId}/agent-statistics`,
      { signal }
    )
  ).data
}

export async function getCanvasAdminAgentCustomers(
  customerId: string,
  query: CanvasAdminAgentCustomerQuery,
  signal?: AbortSignal
): Promise<CanvasAdminAgentCustomerPage> {
  return (
    await api.get<CanvasAdminAgentCustomerPage>(
      `${webBase}/admin/customers/${customerId}/agent-customers`,
      { params: query, signal }
    )
  ).data
}

export async function getCanvasAdminAgentCustomerModelUsage(
  customerId: string,
  referredCustomerId: string,
  query: { page: number; pageSize: 10 | 20 | 30 | 40 | 50 | 100 },
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminAgentModelUsageRow>> {
  return (
    await api.get<CanvasPage<CanvasAdminAgentModelUsageRow>>(
      `${webBase}/admin/customers/${customerId}/agent-customers/${referredCustomerId}/model-usage`,
      { params: query, signal }
    )
  ).data
}

export async function changeCanvasAdminInviteCodeStatus(
  inviteCodeId: string,
  action: 'pause' | 'resume' | 'revoke'
): Promise<CanvasAdminInviteCode> {
  return (
    await api.post(
      `${webBase}/admin/invite-codes/${inviteCodeId}/${action}`,
      { confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey(`web-invite-${action}`),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

function idempotencyKey(scope: string): string {
  return `${scope}-${crypto.randomUUID()}`
}

export async function planCanvasModelCatalogImport(
  source: ModelCatalogImportSource
): Promise<ModelCatalogImportPlan> {
  return (
    await api.post<ModelCatalogImportPlan>(
      `${webBase}/admin/model-catalog-imports/plan`,
      source,
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-catalog-plan') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function previewCanvasModelCatalogOverrides(input: {
  importId: string
  overrides: ModelCatalogOverride[]
}): Promise<ModelCatalogImportPlan> {
  return (
    await api.post<ModelCatalogImportPlan>(
      `${webBase}/admin/model-catalog-imports/${encodeURIComponent(input.importId)}/overrides`,
      { overrides: input.overrides },
      { skipErrorHandler: true }
    )
  ).data
}

export async function publishCanvasModelCatalogImport(input: {
  importId: string
  expectedPlanToken: string
  overrides?: ModelCatalogOverride[]
}): Promise<ModelCatalogPublication> {
  const body = {
    confirmed: true,
    expectedPlanToken: input.expectedPlanToken,
    ...(input.overrides?.length ? { overrides: input.overrides } : {}),
  } satisfies ModelCatalogImportPublicationRequest
  return (
    await api.post<ModelCatalogPublication>(
      `${webBase}/admin/model-catalog-imports/${encodeURIComponent(input.importId)}/publications`,
      body,
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-catalog-publish') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasClientPresentation(): Promise<CanvasClientPresentation> {
  return (
    await api.get<CanvasClientPresentation>(
      `${webBase}/admin/client-presentation`
    )
  ).data
}

/** The caller keeps the idempotency key of one publish attempt so a retry replays it. */
export async function publishCanvasClientPresentation(input: {
  body: CanvasClientPresentationPublicationRequest
  idempotencyKey: string
}): Promise<{ id: string; revision: number; effectiveAt: string }> {
  return (
    await api.post(
      `${webBase}/admin/client-presentation/publications`,
      input.body,
      {
        headers: { 'Idempotency-Key': input.idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAdminModelTags(): Promise<
  CanvasAdminModelTag[]
> {
  return (await api.get<CanvasAdminModelTag[]>(`${webBase}/admin/model-tags`))
    .data
}

export async function publishCanvasExecutionTargetPresentation(input: {
  executionTargetId: string
  enabled: boolean
  expectedVersion: number
}) {
  const { executionTargetId, enabled, expectedVersion } = input
  return (
    await api.post(
      `${webBase}/admin/model-execution-targets/${encodeURIComponent(executionTargetId)}/presentation`,
      { enabled, expectedVersion, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey(
            'web-execution-target-presentation'
          ),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function publishCanvasParameterCombinationControl(input: {
  parameterCombinationId: string
  enabled: boolean
  reason: string
}) {
  const reason = input.reason.trim()
  return (
    await api.post(
      `${webBase}/admin/model-resource-controls/publications`,
      {
        resourceType: 'PARAMETER_COMBINATION',
        resourceId: input.parameterCombinationId,
        enabled: input.enabled,
        ...(reason ? { reason } : {}),
        confirmed: true,
      },
      {
        headers: {
          'Idempotency-Key': idempotencyKey(
            'web-parameter-combination-control'
          ),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function redeemCanvasRechargeCode(
  code: string
): Promise<CanvasRechargeCodeRedemptionResult> {
  return (
    await api.post(
      '/canvas-api/v1/recharge-code-redemptions',
      { code },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-redeem') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function cancelCanvasLimitedPricePromotion(
  promotionVersionId: string
) {
  return (
    await api.post(
      `${webBase}/admin/limited-price-promotions/${promotionVersionId}/cancel`,
      { confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-limited-special-cancel'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasPointIssuanceRates() {
  return (
    await api.get<import('./types').CanvasPointIssuanceRateVersion[]>(
      `${webBase}/admin/point-issuance-rates`
    )
  ).data
}

export async function getCanvasTaskPolicySettings() {
  return (
    await api.get<import('./types').CanvasTaskPolicySettings>(
      `${webBase}/admin/task-policy-settings`
    )
  ).data
}

export async function getCanvasRuntimeConfiguration(): Promise<CanvasRuntimeConfiguration> {
  return (
    await api.get<CanvasRuntimeConfiguration>(
      `${webBase}/admin/runtime-configuration`
    )
  ).data
}

export async function getCanvasProviderConfiguration(
  query: CanvasProviderConfigurationQuery,
  signal?: AbortSignal
): Promise<CanvasProviderConfiguration> {
  return (
    await api.get<CanvasProviderConfiguration>(
      `${webBase}/admin/provider-configuration`,
      { params: query, signal }
    )
  ).data
}

export async function getCanvasProviderCredentialGroupChanges(
  credentialGroupId: string,
  query: { page: number; pageSize: 10 | 20 | 30 | 40 | 50 | 100 },
  signal?: AbortSignal
): Promise<CanvasPage<CanvasProviderCredentialGroupChange>> {
  return (
    await api.get<CanvasPage<CanvasProviderCredentialGroupChange>>(
      `${webBase}/admin/provider-credential-groups/${encodeURIComponent(credentialGroupId)}/changes`,
      { params: query, signal }
    )
  ).data
}

export async function publishCanvasTaskMediaStorage(input: {
  /** Omitted: the default storage. A new name creates an input storage. */
  storageKey?: string
  driver?: 'S3' | 'QINIU'
  driverConfig?: CanvasS3DriverConfig
  endpoint?: string
  mediaBucket?: string
  mediaCredentials?: { accessKeyId: string; secretAccessKey: string }
  inputRetentionHours?: number
  outputRetentionHours?: number
  agentFileRetentionHours?: number
  downloadUrlTtlSeconds?: number
  reason?: string
}) {
  return (
    await api.post(
      `${webBase}/admin/runtime-storage/task-media/publications`,
      { ...input, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-task-media-storage'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

/** Deletes an input storage; refused while a model or an undeleted input still uses it. */
export async function retireCanvasInputStorage(storageKey: string) {
  return (
    await api.post(
      `${webBase}/admin/runtime-storage/task-media/${encodeURIComponent(storageKey)}/retirement`,
      undefined,
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-input-storage-retirement'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function publishCanvasProviderCredentialGroup(input: {
  providerId: string
  credentialGroupId?: string
  name: string
  apiKey: string
  expectedCredentialGroupVersionId?: string
  expectedBindings?: Array<{
    customerModelId: string
    bindingId: string
    bindingVersion: number
  }>
  reason?: string | null
}) {
  return (
    await api.post(
      `${webBase}/admin/provider-credential-groups/publications`,
      { ...input, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-provider-credentials'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function publishCanvasCredentialGroupManagement(input: {
  credentialGroupId: string
  expectedCredentialGroupVersionId: string
  name: string
  apiKey?: string
  customerModelIds: string[]
  expectedBindings: Array<{
    customerModelId: string
    bindingId: string | null
    bindingVersion: number | null
  }>
  reason?: string | null
}) {
  const { credentialGroupId, ...body } = input
  return (
    await api.post(
      `${webBase}/admin/provider-credential-groups/${encodeURIComponent(credentialGroupId)}/management-publications`,
      { ...body, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-provider-group-management'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function archiveCanvasCredentialGroup(input: {
  credentialGroupId: string
  expectedCredentialGroupVersionId: string
  reason?: string | null
}) {
  const { credentialGroupId, ...body } = input
  return (
    await api.post(
      `${webBase}/admin/provider-credential-groups/${encodeURIComponent(credentialGroupId)}/archive`,
      { ...body, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-provider-group-archive'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function restoreCanvasCredentialGroup(input: {
  credentialGroupId: string
  expectedCredentialGroupVersionId: string
  reason?: string | null
}) {
  const { credentialGroupId, ...body } = input
  return (
    await api.post(
      `${webBase}/admin/provider-credential-groups/${encodeURIComponent(credentialGroupId)}/restore`,
      { ...body, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-provider-group-restore'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function checkCanvasTaskMediaStorage(
  storageConfigVersionId: string
) {
  return (
    await api.post<import('./types').CanvasRuntimeConnectionCheck>(
      `${webBase}/admin/runtime-storage/task-media/${storageConfigVersionId}/checks`,
      undefined,
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-storage-check') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function publishConfirmedCanvasTaskPolicySettings(input: {
  quoteTtlSeconds?: number
  bonusFailureGraceDays?: number
  paidExpiryDays?: number
}) {
  return (
    await api.post<import('./types').CanvasTaskPolicySettings>(
      `${webBase}/admin/task-policy-settings/publications`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-task-policy') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function publishConfirmedCanvasPointIssuanceRate(input: {
  pointsPerRmb: string
  decisionSummary?: string
}) {
  return (
    await api.post(
      `${webBase}/admin/point-issuance-rates/publications`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-rate-confirmed') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasPriceGroups() {
  return (
    await api.get<import('./types').CanvasPriceGroupVersion[]>(
      `${webBase}/admin/price-groups`
    )
  ).data
}

export async function publishConfirmedCanvasPriceGroup(input: {
  internalName: string
}) {
  return (
    await api.post(
      `${webBase}/admin/price-groups/publications`,
      { ...input, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-price-group-confirmed'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAdminRechargeOrders(
  input: {
    orderId?: string
    orderNumber?: string
    customer?: string
    customerId?: string
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
    eligibleForPaidCorrection?: boolean
    status?:
      | 'CREATED'
      | 'PAYMENT_PENDING'
      | 'PAID'
      | 'CODE_ACTIVATED'
      | 'CANCELLED'
    timeField?: 'createdAt' | 'redeemedAt'
    from?: string
    to?: string
    createdFrom?: string
    createdTo?: string
    redeemedFrom?: string
    redeemedTo?: string
    sortBy?:
      | 'orderNumber'
      | 'customer'
      | 'status'
      | 'amount'
      | 'purchasedPoints'
      | 'issuedBonusPoints'
      | 'availablePaidPoints'
      | 'availableBonusPoints'
      | 'remainingCorrectionPoints'
      | 'createdAt'
      | 'redeemedAt'
    sortOrder?: 'asc' | 'desc'
  },
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminRechargeOrder>> {
  return (
    await api.get(`${webBase}/admin/recharge-orders`, {
      params: { page: 1, pageSize: 20, ...input },
      signal,
    })
  ).data
}

export async function getCanvasAdminCustomerPointLots(
  customerId: string,
  query: {
    lotId?: string
    rechargeOrderNumber?: string
    type?: 'PAID' | 'BONUS' | 'GRACE_BONUS'
    sourceType?:
      | 'RECHARGE_CODE'
      | 'REGISTRATION_BONUS'
      | 'INVITE_BONUS'
      | 'PROMOTION'
      | 'CUSTOMER_SERVICE'
      | 'MANUAL_GRANT'
      | 'GRACE_TRANSFER'
    availableOnly?: boolean
    from?: string
    to?: string
    expiresFrom?: string
    expiresTo?: string
    sortBy?:
      | 'type'
      | 'source'
      | 'availablePoints'
      | 'reservedPoints'
      | 'expiresAt'
      | 'issuedAt'
    sortOrder?: 'asc' | 'desc'
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminPointLot>> {
  return (
    await api.get(`${webBase}/admin/customers/${customerId}/point-lots`, {
      params: { page: 1, pageSize: 20, ...query },
      signal,
    })
  ).data
}

export async function getCanvasAdminCustomerPointLedger(
  customerId: string,
  query: {
    relatedRecord?: string
    reason?: string
    taskId?: string
    refundId?: string
    pointReturnId?: string
    eventType?: string
    from?: string
    to?: string
    sortOrder?: 'asc' | 'desc'
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasPointLedgerItem>> {
  return (
    await api.get(`${webBase}/admin/customers/${customerId}/point-ledger`, {
      params: { page: 1, pageSize: 20, ...query },
      signal,
    })
  ).data
}

export async function getCanvasAdminCustomerTasks(
  customerId: string,
  query: {
    taskId?: string
    model?: string
    upstreamTaskId?: string
    executionStatus?: string
    billingStatus?: string
    from?: string
    to?: string
    sortBy?:
      | 'taskId'
      | 'model'
      | 'quotedPoints'
      | 'settledPoints'
      | 'executionStatus'
      | 'billingStatus'
      | 'acceptedAt'
      | 'completedAt'
    sortOrder?: 'asc' | 'desc'
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminCustomerTask>> {
  return (
    await api.get(`${webBase}/admin/customers/${customerId}/tasks`, {
      params: { page: 1, pageSize: 20, ...query },
      signal,
    })
  ).data
}

export async function getCanvasAdminCustomers(
  query: {
    username?: string
    /** A username that contains the text, or the exact New API user ID when it is digits. */
    search?: string
    email?: string
    status?: 'ACTIVE' | 'SUSPENDED' | 'CLOSED'
    agentIdentity?: 'ALL' | 'AGENT' | 'CUSTOMER'
    agentPrincipalId?: string
    noAgent?: boolean
    recharge?: 'RECHARGED' | 'NOT_RECHARGED'
    sortBy?:
      | 'customer'
      | 'status'
      | 'availablePoints'
      | 'rechargedPoints'
      | 'activeDays'
      | 'createdAt'
    sortOrder?: 'asc' | 'desc'
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
  } = {},
  signal?: AbortSignal
): Promise<CanvasAdminCustomerPage> {
  return (
    await api.get(`${webBase}/admin/customers`, {
      params: { page: 1, pageSize: 20, ...query },
      signal,
    })
  ).data
}

export async function getCanvasAdminCustomer(
  customerId: string,
  signal?: AbortSignal
): Promise<CanvasAdminCustomer> {
  return (
    await api.get<CanvasAdminCustomer>(
      `${webBase}/admin/customers/${customerId}`,
      { signal }
    )
  ).data
}

export async function getCanvasOrderPointReturns(
  customerId: string,
  rechargeOrderId: string,
  query: {
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
    operator?: string
    reason?: string
    from?: string
    to?: string
    sortOrder?: 'asc' | 'desc'
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasOrderPointReturnRecord>> {
  return (
    await api.get(
      `${webBase}/admin/customers/${customerId}/recharge-orders/${rechargeOrderId}/point-returns`,
      { params: { page: 1, pageSize: 20, ...query }, signal }
    )
  ).data
}

export async function previewCanvasOrderPointReturn(input: {
  rechargeOrderId: string
  points: string
}): Promise<CanvasOrderPointReturnPreview> {
  return (
    await api.post(`${webBase}/admin/point-returns/preview`, input, {
      skipErrorHandler: true,
    })
  ).data
}

export async function createCanvasOrderPointReturn(
  input: {
    rechargeOrderId: string
    points: string
    reason: string
    expectedAvailablePaidPoints: string
    expectedCumulativeReturnedPoints: string
    expectedReferenceAmountMinor: string
  },
  requestKey = idempotencyKey('web-point-return')
): Promise<CanvasOrderPointReturn> {
  return (
    await api.post(
      `${webBase}/admin/point-returns`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': requestKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasCustomerPointLots(
  query: Parameters<typeof getCanvasAdminCustomerPointLots>[1] = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminPointLot>> {
  return (
    await api.get(`${webBase}/customer/point-lots`, {
      params: { page: 1, pageSize: 20, ...query },
      signal,
    })
  ).data
}

export async function getCanvasCustomerPointLedger(
  query: {
    relatedRecord?: string
    reason?: string
    taskId?: string
    refundId?: string
    pointReturnId?: string
    eventType?: string
    from?: string
    to?: string
    sortOrder?: 'asc' | 'desc'
    page?: number
    pageSize?: 10 | 20 | 30 | 40 | 50 | 100
  } = {},
  signal?: AbortSignal
): Promise<CanvasPage<CanvasPointLedgerItem>> {
  return (
    await api.get(`${webBase}/customer/point-ledger`, {
      params: { page: 1, pageSize: 20, ...query },
      signal,
    })
  ).data
}

export async function grantCanvasManualBonus(input: {
  customerId: string
  points: string
  expiresAt: string
  reason: string
}) {
  return (
    await api.post(
      `${webBase}/admin/point-adjustments/manual-bonus`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-manual-bonus') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function grantCanvasPaidCorrection(input: {
  rechargeOrderId: string
  points: string
  reason: string
}) {
  return (
    await api.post(
      `${webBase}/admin/point-adjustments/paid-corrections`,
      { ...input, confirmed: true },
      {
        headers: {
          'Idempotency-Key': idempotencyKey('web-paid-correction'),
        },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function deductCanvasPointLot(input: {
  pointLotId: string
  points: string
  reason: string
}) {
  return (
    await api.post(
      `${webBase}/admin/point-adjustments/deductions`,
      { ...input, confirmed: true },
      {
        headers: { 'Idempotency-Key': idempotencyKey('web-point-deduction') },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasCustomerPriceAssignments(
  customerId: string,
  query: {
    page: number
    pageSize: number
    group?: string
    sortOrder: 'asc' | 'desc'
  },
  signal?: AbortSignal
): Promise<import('./types').CanvasCustomerPriceAssignments> {
  return (
    await api.get<import('./types').CanvasCustomerPriceAssignments>(
      `${webBase}/admin/customers/${encodeURIComponent(customerId)}/price-group-assignments`,
      { params: query, signal }
    )
  ).data
}

export async function assignCanvasCustomerPriceGroup(
  customerId: string,
  input: { priceGroupId: string; reason: string },
  key: string
) {
  return (
    await api.post(
      `${webBase}/admin/customers/${encodeURIComponent(customerId)}/price-group-assignments`,
      { ...input, confirmed: true },
      { headers: { 'Idempotency-Key': key }, skipErrorHandler: true }
    )
  ).data
}

export async function getCanvasCustomerBusinessFacts(
  customerId: string,
  query: {
    page: number
    pageSize: number
    sortOrder: 'asc' | 'desc'
    kind?: import('./types').CanvasBusinessFactKind
    name?: string
    status?: string
    from?: string
    to?: string
  },
  root?: { kind: import('./types').CanvasBusinessFactKind; id: string },
  signal?: AbortSignal
): Promise<import('./types').CanvasBusinessFactPage> {
  const suffix = root
    ? `/${encodeURIComponent(root.kind)}/${encodeURIComponent(root.id)}`
    : ''
  return (
    await api.get<import('./types').CanvasBusinessFactPage>(
      `${webBase}/admin/customers/${encodeURIComponent(customerId)}/business-facts${suffix}`,
      { params: query, signal }
    )
  ).data
}

// SUPPORT-CHAT-001: 客户管理 › 客服会话 and 客服设置.
export const supportQueryKeys = {
  all: ['canvas-cloud', 'admin', 'support'] as const,
  conversations: ['canvas-cloud', 'admin', 'support', 'conversations'] as const,
  pendingCount: ['canvas-cloud', 'admin', 'support', 'pending-count'] as const,
  settings: ['canvas-cloud', 'admin', 'support', 'settings'] as const,
  failureAlerts: [
    'canvas-cloud',
    'admin',
    'support',
    'failure-alerts',
  ] as const,
}

export async function getCanvasAdminSupportConversations(
  query: CanvasAdminSupportConversationQuery,
  signal?: AbortSignal
): Promise<CanvasPage<CanvasAdminSupportConversation>> {
  return (
    await api.get<CanvasPage<CanvasAdminSupportConversation>>(
      `${webBase}/admin/support/conversations`,
      { params: query, signal }
    )
  ).data
}

/**
 * Opens the customer's one conversation so an administrator can write first (SUPPORT-PROACTIVE-001). It writes no message:
 * until the first one the conversation stays out of the list and out of the client.
 */
export async function openCanvasAdminSupportConversation(
  customerId: string
): Promise<CanvasAdminSupportConversation> {
  return (
    await api.post<CanvasAdminSupportConversation>(
      `${webBase}/admin/support/conversations`,
      { customerId },
      { skipErrorHandler: true }
    )
  ).data
}

export async function getCanvasAdminSupportPendingCount(
  signal?: AbortSignal
): Promise<number> {
  return (
    await api.get<{ count: number }>(`${webBase}/admin/support/pending-count`, {
      signal,
    })
  ).data.count
}

export async function getCanvasAdminSupportMessages(
  conversationId: string,
  query: { after?: number; before?: number; limit?: number },
  signal?: AbortSignal
): Promise<CanvasAdminSupportMessages> {
  return (
    await api.get<CanvasAdminSupportMessages>(
      `${webBase}/admin/support/conversations/${encodeURIComponent(conversationId)}/messages`,
      { params: query, signal }
    )
  ).data
}

export async function replyCanvasAdminSupportConversation(request: {
  conversationId: string
  /** popup false: the client lights its dot without the preview card. */
  input: { text?: string; attachmentIds?: string[]; popup: boolean }
  idempotencyKey: string
}): Promise<{ messages: CanvasAdminSupportMessage[] }> {
  return (
    await api.post<{ messages: CanvasAdminSupportMessage[] }>(
      `${webBase}/admin/support/conversations/${encodeURIComponent(request.conversationId)}/messages`,
      request.input,
      {
        headers: { 'Idempotency-Key': request.idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function markCanvasAdminSupportHandled(request: {
  conversationId: string
  idempotencyKey: string
}): Promise<void> {
  await api.post(
    `${webBase}/admin/support/conversations/${encodeURIComponent(request.conversationId)}/handled`,
    undefined,
    {
      headers: { 'Idempotency-Key': request.idempotencyKey },
      skipErrorHandler: true,
    }
  )
}

export async function issueCanvasAdminSupportAttachment(request: {
  conversationId: string
  input: {
    kind: 'IMAGE'
    mimeType: 'image/webp' | 'image/png' | 'image/jpeg'
    sizeBytes: number
    sha256: string
    md5: string
  }
  idempotencyKey: string
}): Promise<CanvasSupportAttachmentIssued> {
  return (
    await api.post<CanvasSupportAttachmentIssued>(
      `${webBase}/admin/support/conversations/${encodeURIComponent(request.conversationId)}/attachments`,
      request.input,
      {
        headers: { 'Idempotency-Key': request.idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

// The local Mock store answers on Cloud paths (/v1/web/...), reached through the same proxy as every other Cloud call; object
// storage answers on its own absolute address, which needs no credentials.
const cloudPath = (url: string) => url.startsWith('/v1/')

/** Sends the bytes where Cloud issued them: a signed PUT, a Qiniu form POST, or the local Mock store. */
export async function uploadIssuedCanvasFile(
  upload: CanvasIssuedUpload,
  file: Blob,
  signal?: AbortSignal
): Promise<void> {
  if (cloudPath(upload.url)) {
    await api.put(`/canvas-api${upload.url}`, file, {
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      signal,
      skipErrorHandler: true,
    })
    return
  }
  const response =
    upload.method === 'PUT'
      ? await fetch(upload.url, {
          method: 'PUT',
          headers: upload.headers,
          body: file,
          signal,
        })
      : await fetch(upload.url, {
          method: 'POST',
          body: (() => {
            const form = new FormData()
            for (const [name, value] of Object.entries(upload.fields)) {
              form.append(name, value)
            }
            form.append(upload.fileField, file)
            return form
          })(),
          signal,
        })
  if (!response.ok) {
    throw new Error(`Upload failed with HTTP ${response.status}`)
  }
}

/** An address the browser can open: storage addresses as they are, a local Mock path as a blob read with credentials. */
export async function resolveCanvasSupportAttachmentUrl(
  url: string
): Promise<string> {
  if (!cloudPath(url)) return url
  const blob = (
    await api.get<Blob>(`/canvas-api${url}`, { responseType: 'blob' })
  ).data
  return URL.createObjectURL(blob)
}

export async function getCanvasAdminSupportSettings(
  signal?: AbortSignal
): Promise<CanvasSupportSettings> {
  return (
    await api.get<CanvasSupportSettings>(`${webBase}/admin/support/settings`, {
      signal,
    })
  ).data
}

export async function setCanvasAdminSupportSettings(
  input: CanvasSupportSettingsInput
): Promise<CanvasSupportSettings> {
  return (
    await api.put<CanvasSupportSettings>(
      `${webBase}/admin/support/settings`,
      input,
      {
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function getCanvasAdminSupportFailureAlerts(
  signal?: AbortSignal
): Promise<CanvasSupportFailureAlerts> {
  return (
    await api.get<CanvasSupportFailureAlerts>(
      `${webBase}/admin/support/failure-alerts`,
      { signal }
    )
  ).data
}

/** Sends the chosen customers the result as a system notice; the customer reads 关于「model」： before the text. */
export async function notifyCanvasAdminSupportFailureAlerts(request: {
  modelKey: string
  alertIds: string[]
  text: string
  /** false: still being worked on; the alerts stay for the next notice. */
  resolved: boolean
  /** false: the client lights its dot without the preview card. */
  popup: boolean
  idempotencyKey: string
}): Promise<{ notified: number }> {
  const { idempotencyKey, ...body } = request
  return (
    await api.post<{ notified: number }>(
      `${webBase}/admin/support/failure-alerts/notify`,
      body,
      {
        headers: { 'Idempotency-Key': idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

export async function dismissCanvasAdminSupportFailureAlerts(request: {
  modelKey: string
  alertIds: string[]
  idempotencyKey: string
}): Promise<{ dismissed: number }> {
  const { idempotencyKey, ...body } = request
  return (
    await api.post<{ dismissed: number }>(
      `${webBase}/admin/support/failure-alerts/dismiss`,
      body,
      {
        headers: { 'Idempotency-Key': idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

// NOTIFICATIONS-001: 运行管理 › 通知.
export const notificationQueryKeys = {
  settings: ['canvas-cloud', 'admin', 'notifications', 'settings'] as const,
}

export async function getCanvasAdminNotificationSettings(
  signal?: AbortSignal
): Promise<CanvasNotificationSettings> {
  return (
    await api.get<CanvasNotificationSettings>(
      `${webBase}/admin/notifications/settings`,
      { signal }
    )
  ).data
}

export async function setCanvasAdminNotificationSettings(
  input: CanvasNotificationSettingsInput
): Promise<CanvasNotificationSettings> {
  return (
    await api.put<CanvasNotificationSettings>(
      `${webBase}/admin/notifications/settings`,
      input,
      { skipErrorHandler: true }
    )
  ).data
}

export async function testCanvasAdminNotificationAddress(
  addressId: string,
  idempotencyKey: string
): Promise<CanvasNotificationTest> {
  return (
    await api.post<CanvasNotificationTest>(
      `${webBase}/admin/notifications/addresses/${addressId}/test`,
      undefined,
      {
        headers: { 'Idempotency-Key': idempotencyKey },
        skipErrorHandler: true,
      }
    )
  ).data
}

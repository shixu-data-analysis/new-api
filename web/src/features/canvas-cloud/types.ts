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
import type { HoldRule } from '@pixmiao/model-catalog/request-validator'

export type CanvasPrincipalType = 'CUSTOMER' | 'PLATFORM_ADMIN' | 'SUPER_ADMIN'

export interface CanvasSession {
  principalId: string
  principalType: CanvasPrincipalType
  displayName: string
  emailMasked: string | null
  inviterEnabled: boolean
  /** A DISABLED inviter keeps its earnings; each withdrawal request takes the whole available balance at that time. */
  inviterStatus: 'ACTIVE' | 'DISABLED' | null
}

export interface CanvasProvisionedAdministrator {
  principalId: string
  principalType: 'SUPER_ADMIN' | 'PLATFORM_ADMIN'
  externalId: string
  displayName: string | null
  createdAt: string
}

export interface CanvasAdminProvisioningStatus {
  bootstrapStatus: 'REQUIRED' | 'COMPLETE' | 'CONFLICT'
  currentRootExternalId: string
  superAdminExternalId: string | null
}

export interface CanvasAdminProvisioningPrincipals {
  items: CanvasProvisionedAdministrator[]
}

export interface CanvasRuntimeConfiguration {
  environment: 'UAT' | 'STG' | 'PROD'
  /** The default storage: outputs, agent files and the inputs of models without a storage of their own. */
  taskMedia: CanvasRuntimeTaskMediaConfiguration | null
  /** Storages that hold the inputs of the models naming them. */
  inputStorages: CanvasRuntimeInputStorage[]
}

/** How the S3 driver reaches a storage. */
export interface CanvasS3DriverConfig {
  region: string
  forcePathStyle: boolean
  uploadEndpoint?: string
  /** 下载加速地址: the download URLs given to people use this host; unset means straight to the storage. */
  downloadEndpoint?: string
  contentLock: 'sha256' | 'md5'
}

export interface CanvasRuntimeTaskMediaConfiguration {
  id: string
  storageKey: string
  driver: 'S3' | 'QINIU'
  driverConfig: CanvasS3DriverConfig
  version: number
  status: string
  endpoint: string
  bucket: string
  accessKeyId: string | null
  credentialsConfigured: boolean
  inputRetentionHours: number
  outputRetentionHours: number
  agentFileRetentionHours: number
  downloadUrlTtlSeconds: number
  reason: string
  effectiveAt: string | null
  createdByPrincipalId: string
  updatedBy: string
  createdAt: string
  latestCheck: CanvasRuntimeConnectionCheck | null
}

/** Outputs and agent files live only in the default storage, so an input storage has no retention for them. */
export interface CanvasRuntimeInputStorage extends Omit<
  CanvasRuntimeTaskMediaConfiguration,
  'outputRetentionHours' | 'agentFileRetentionHours'
> {
  usage: { models: number; inputs: number; lastDeleteAfter: string | null }
}

export interface CanvasProviderConfigurationQuery {
  credentialGroupStatus?: 'ACTIVE' | 'ARCHIVED'
  providerId?: string
  credentialGroupId?: string
  modelScope: 'BOUND_TO_GROUP' | 'GROUP_MANAGEMENT'
  search?: string
  modelKey?: string
  modelStatus?: string
  sortBy: 'effectiveDisplayName' | 'modelKey' | 'status'
  sortOrder: 'asc' | 'desc'
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
}

export interface CanvasProviderConfiguration {
  environment: 'UAT' | 'STG' | 'PROD'
  selectedProviderId: string | null
  selectedCredentialGroupId: string | null
  providers: Array<{
    id: string
    code: string
    name: string
    credentialSchemes: string[]
  }>
  credentialGroups: Array<{
    id: string
    credentialGroupId: string
    providerId: string
    providerCode: string
    name: string
    version: number
    status: string
    lifecycleStatus: 'ACTIVE' | 'ARCHIVED'
    archivedAt: string | null
    schemeNames: string[]
    reason: string | null
    effectiveAt: string | null
    createdByPrincipalId: string
    updatedBy: string
    createdAt: string
    boundModelCount: number
    versionCount: number
  }>
  models: CanvasPage<CanvasProviderModel>
}

export interface CanvasProviderModel {
  id: string
  modelKey: string
  modelVersion: number
  channelCode: string
  isLatestVersion: boolean
  isSelectable: boolean
  isHistoricalBinding: boolean
  effectiveDisplayName: string
  catalogDefaultName: string
  executionTargets: Array<{ id: string; upstreamModelId: string }>
  capability:
    | 'chat.generate'
    | 'image.generate'
    | 'video.generate'
    | 'audio.generate'
  status: string
  providerId: string
  providerCode: string
  providerChannelId: string
  credentialBindingId: string | null
  credentialBindingVersion: number | null
  credentialBindingEffectiveAt: string | null
  credentialGroupId: string | null
  credentialGroupName: string | null
  credentialGroupVersionId: string | null
  credentialGroupVersion: number | null
}

export interface CanvasProviderCredentialGroupChange {
  id: string
  occurredAt: string
  operator: string | null
  type:
    | 'GROUP_CREATED'
    | 'GROUP_RENAMED'
    | 'KEY_REPLACED'
    | 'MODEL_BINDING_CHANGED'
    | 'MODEL_REBOUND'
    | 'GROUP_ARCHIVED'
    | 'GROUP_RESTORED'
    | 'GROUP_UPDATED'
  outcome: 'SUCCESS'
  reason: string | null
  changes: Array<{
    type?: string
    before?: string | null
    after?: string | null
    groupName?: string
    displayNameSnapshot?: string
    fromGroup?: string | null
    toGroup?: string | null
  }>
}

export interface CanvasCredentialRotationPreview {
  credentialGroupId: string
  providerId: string
  name: string
  currentCredentialGroupVersionId: string
  currentVersion: number
  nextVersion: number
  affectedModels: Array<{
    customerModelId: string
    modelKey: string
    effectiveDisplayName: string
    catalogDefaultName: string
    bindingId: string
    bindingVersion: number
  }>
}

export interface CanvasRuntimeConnectionCheck {
  outcome: 'PASSED' | 'FAILED'
  reasonCode: string | null
  checkedBy?: string
  checkedAt: string
}

export interface CanvasAdminRechargeCode {
  id: string
  remark: string | null
  currency: 'CNY'
  amountMinor: string
  points: string
  bonusPoints: string
  bonusTtlDays: number | null
  createdAt: string
  expiresAt: string
  totalCount: number
  availableCount: number
  redeemedCount: number
  expiredCount: number
  voidCount: number
}

export interface CanvasAdminRechargeCodePage {
  items: CanvasAdminRechargeCode[]
  matchedCode: CanvasAdminRechargeCodeBatchItem | null
  total: number
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
}

export interface CanvasAdminRechargeCodeBatchItem {
  maskedCode: string
  status: 'ACTIVE' | 'REDEEMED' | 'VOID' | 'EXPIRED'
  redeemedAt: string | null
}

export interface CanvasAdminRechargeCodeBatchItems {
  items: CanvasAdminRechargeCodeBatchItem[]
  matchedCount: number
  totalCount: number
}

export type CanvasAdminRechargeCodeExactSearchPage = CanvasAdminRechargeCodePage

export interface CanvasAdminRechargeCodeQuery {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  status?: 'ACTIVE' | 'REDEEMED' | 'VOID' | 'EXPIRED'
  createdFrom?: string
  createdTo?: string
  sortBy: 'remark' | 'status' | 'amount' | 'points' | 'createdAt' | 'expiresAt'
  sortOrder: 'asc' | 'desc'
}

export interface CanvasAdminRechargeCodeExactSearch extends CanvasAdminRechargeCodeQuery {
  code: string
}

export interface CanvasIssuedRechargeCodes {
  created: boolean
  codes: Array<{ id: string; code: string }>
  batch: CanvasAdminRechargeCode
}

export type CanvasInviteCodeStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'PAUSED'
  | 'REVOKED'
  | 'EXPIRED'

export interface CanvasAdminInviteCode {
  id: string
  maskedCode: string
  codeMode: 'GENERATED' | 'CUSTOM'
  status: CanvasInviteCodeStatus
  redeemable: boolean
  unavailableReasons: Array<
    | 'DRAFT'
    | 'NOT_STARTED'
    | 'PAUSED'
    | 'EXPIRED'
    | 'TEMPORARILY_FULL'
    | 'EXHAUSTED'
    | 'REVOKED'
  >
  allowedActions: Array<
    | 'DISPLAY'
    | 'COPY'
    | 'PAUSE'
    | 'RESUME'
    | 'EXTEND_EXPIRATION'
    | 'EXPAND_CAPACITY'
    | 'REVOKE'
  >
  maxRegistrations: string
  reservedCount: string
  activeReservedCount: string
  consumedCount: string
  activatedCustomers: string
  remainingCount: string
  validFrom: string
  expiresAt: string
  priceGroupId: string
  priceGroupCode: string
  priceGroupName: string
  initialBonusPoints: string | null
  initialBonusTtlDays: number | null
  promotionVersionId: string | null
  referralSource: string | null
  agent: CanvasAgentReference | null
  pausedAt: string | null
  revokedAt: string | null
  createdAt: string
}

export interface CanvasInviteCodeOptions {
  agents: CanvasAgentReference[]
  priceGroups: Array<{ id: string; code: string; internalName: string }>
  promotions: Array<{
    id: string
    code: string
    internalName: string
    version: number
    status: string
    bonusPoints: string
    bonusTtlDays: number
  }>
}

export interface CanvasAgentReference {
  principalId: string
  username: string
}

export interface CanvasAgentProfile {
  principalId: string
  username: string
  status: 'ACTIVE' | 'DISABLED'
  createdAt: string
}

export interface CanvasAdminAgentQuery {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  search?: string
  status?: CanvasAgentProfile['status']
  principalId?: string
  sortBy: 'username' | 'status' | 'createdAt'
  sortOrder: 'asc' | 'desc'
}

export interface CanvasInvitationExactFilter {
  username: string
  status: CanvasAgentProfile['status']
}

export interface CanvasAdminAgentPage extends CanvasPage<CanvasAgentProfile> {
  exactFilter: CanvasInvitationExactFilter | null
}

export interface CanvasAdminInviteCodeQuery {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  priceGroup?: string
  inviter?: string
  inviterPrincipalId?: string
  status?: CanvasInviteCodeStatus
  sortBy:
    | 'code'
    | 'status'
    | 'priceGroup'
    | 'inviter'
    | 'capacity'
    | 'validFrom'
    | 'expiresAt'
    | 'createdAt'
  sortOrder: 'asc' | 'desc'
}

export interface CanvasAdminInviteCodePage extends CanvasPage<CanvasAdminInviteCode> {
  exactFilter: CanvasInvitationExactFilter | null
}

export interface CanvasAgentWorkspace {
  profile: {
    principalId: string
    username: string
    status: 'ACTIVE'
  }
  summary: CanvasAgentCustomerSummary
}

/** The overview of an agent's customers, the same for the agent and the administrator. */
export interface CanvasAgentCustomerSummary {
  activatedCustomers: number
  customersWithConsumption: number
  rechargedPoints: string
  consumedPoints: string
}

/** A current price group of the agent's customers: an option of the administrator's customer filter. */
export interface CanvasAgentPriceGroupSummary {
  priceGroupId: string
  priceGroupName: string
  currentCustomers: number
}

export interface CanvasAgentModelUsageRow {
  priceGroupId: string
  priceGroupName: string
  customerModelId: string
  modelKey: string
  effectiveDisplayName: string
  combinationKey: string
  parameters: Record<string, unknown>
  billingUnit: CanvasBillingUnit
  usage: {
    requests: string
    seconds: string
    characters: string | null
    inputTokens: string | null
    outputTokens: string | null
    cacheReadTokens: string | null
    cacheWriteTokens: string | null
    cacheWrite1hTokens: string | null
    imageInputTokens: string | null
    totalTokens: string | null
    totalWithVideoInputTokens: string | null
  }
  successfulTasks: number
  settledPoints: string
  agentPriceSnapshot: string | Partial<CanvasTokenRateVector> | null
  agentPriceSnapshotStatus: 'MISSING' | 'SINGLE' | 'VARIES'
}

export interface CanvasAdminAgentModelUsageRow extends CanvasAgentModelUsageRow {
  modelUsageAmount: string | null
  amountIncomplete: boolean
}

export interface CanvasAgentModelPrice {
  customerModelId: string
  modelKey: string
  effectiveDisplayName: string
  catalogDefaultName: string
  description: string | null
  capability: string
  tags: Array<{ id: string; name: string }>
  iconKey: string | null
  iconColor: string | null
  badges: CanvasCatalogModelBadge[]
  priceGroups: Array<{
    priceGroupId: string
    priceGroupName: string
    prices: Array<{
      combinationKey: string
      parameters: Record<string, unknown>
      billingUnit: CanvasBillingUnit
      customerPoints: string
      customerTokenRates: Partial<CanvasTokenRateVector> | null
      modelPriceCny: string | Partial<CanvasTokenRateVector> | null
      timeOfDaySchedule?: CanvasTimeOfDaySchedule
      inputSurcharge?: CanvasInputSurcharge
      modelSurchargeCny?: CanvasInputSurchargeCny
    }>
  }>
}

export interface CanvasAgentInviteCode {
  id: string
  maskedCode: string
  status: CanvasInviteCodeStatus
  priceGroupId: string
  priceGroupName: string
  maxRegistrations: string
  reservedCount: string
  consumedCount: string
  remainingCount: string
  validFrom: string
  expiresAt: string
  activatedCustomers: string
  createdAt: string
}

export interface CanvasAgentInviteCodePage extends CanvasPage<CanvasAgentInviteCode> {
  filters: { priceGroups: Array<{ id: string; name: string }> }
}

export interface CanvasAgentCustomer {
  id: string
  username: string | null
  status: 'ACTIVE' | 'SUSPENDED' | 'CLOSED'
  activatedAt: string | null
  currentPriceGroup: { id: string; name: string }
  /** Counted for the returned page only, so the column cannot be sorted. */
  successfulTasks: number
  rechargedPoints: string
  consumedPoints: string
  /** Dates within the page's `recentDays` on which the customer submitted a task. */
  activeDays: string[]
}

export interface CanvasAgentCustomerPage extends CanvasPage<CanvasAgentCustomer> {
  /** Today and the six days before it as Beijing dates, oldest first. */
  recentDays: string[]
}

export interface CanvasAgentInviteCodeQuery {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  status?: CanvasInviteCodeStatus
  priceGroupId?: string
  sortBy:
    | 'code'
    | 'status'
    | 'capacity'
    | 'activatedCustomers'
    | 'expiresAt'
    | 'createdAt'
  sortOrder: 'asc' | 'desc'
}

export interface CanvasAgentCustomerQuery {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  username?: string
  status?: CanvasAgentCustomer['status']
  sortBy:
    | 'customer'
    | 'status'
    | 'rechargedPoints'
    | 'consumedPoints'
    | 'activeDays'
    | 'activatedAt'
    | 'currentPriceGroup'
  sortOrder: 'asc' | 'desc'
}

/** The administrator's row of an agent's customer: the agent's row plus the masked email and the agent display amount. */
export interface CanvasAdminAgentCustomer extends CanvasAgentCustomer {
  emailMasked: string | null
  modelUsageAmount: string | null
  amountIncomplete: boolean
}

export interface CanvasAdminAgentCustomerPage extends CanvasPage<CanvasAdminAgentCustomer> {
  recentDays: string[]
}

/** The administrator's customer list also filters by email and by the customers currently on one price group. */
export interface CanvasAdminAgentCustomerQuery extends CanvasAgentCustomerQuery {
  email?: string
  priceGroupId?: string
}

export interface CanvasAdminAgentStatistics {
  profile: CanvasAgentProfile
  summary: CanvasAgentCustomerSummary
  /** Options of the customer filter by current price group. */
  priceGroups: CanvasAgentPriceGroupSummary[]
}

export interface CanvasAgentModelPricePage extends CanvasPage<CanvasAgentModelPrice> {
  /** Categories of the selected type in its administrator order; every count follows the type and the search. */
  filters: {
    capabilities: string[]
    tags: Array<{ id: string; name: string; count: number }>
    totalCount: number
    untaggedCount: number
    /** The generation type applied; with DEFAULT and no type, the first type with models in client order. */
    selectedCapability: string | null
    /** The category filter applied: a category id, UNTAGGED, or null for all; DEFAULT is resolved here. */
    selectedTagId: string | null
  }
  iconVisibility: CanvasClientIconVisibility
}

export type CanvasBillingUnit =
  | 'REQUEST'
  | 'SECOND'
  | 'MILLION_TOKENS'
  | 'THOUSAND_CHARACTERS'
export type CanvasTokenCategory =
  | 'input'
  | 'output'
  | 'cacheRead'
  | 'cacheWrite'
  | 'cacheWrite1h'
  | 'imageInput'
  | 'total'
  | 'totalWithVideoInput'
/** A key of a Token price: a category, or "category@n" for input tier n of a text model (Catalog inputTiers). */
export type CanvasTokenRateKey =
  | CanvasTokenCategory
  | `${CanvasTokenCategory}@${number}`
export type CanvasTokenRateVector = Record<CanvasTokenCategory, string>
// Text and image rates carry input and output, a video's only the total (VIDEO-TOKEN-BILLING-001).
export type CanvasModelPricingTokenRateVector = {
  input?: string
  output?: string
  cacheRead?: string
  cacheWrite?: string
  cacheWrite1h?: string
  imageInput?: string
  total?: string
  totalWithVideoInput?: string
}
export interface CanvasTokenCategoryRisk {
  category: CanvasTokenRateKey
  providerRateRmb: string
  customerRatePoints: string
  breakEvenPointsCeil: string
  belowBreakEven: boolean
  otherVariableCostRmb?: string
  failedUnrecoverableCostRmb?: string
  riskBufferRmb?: string
  kTheoryRmb?: string
  kPricingRmb?: string
  pricingBreakEvenPointsCeil?: string
  targetMarginPointsCeil?: string
  recommendedCustomerRatePoints?: string
  belowPricingBreakEven?: boolean
  belowTargetMargin?: boolean
}

export interface CanvasCreatedInviteCode {
  item: CanvasAdminInviteCode
  code: string | null
}

export interface CanvasInviteCodeAvailability {
  available: boolean
  unavailableReasons: string[]
}

export interface CanvasInviteCodeExtensionPreview {
  item: CanvasAdminInviteCode
  expectedExpiresAt: string
  currentExpiresAt: string
  newExpiresAt: string
  redeemable: boolean
  unavailableReasons: CanvasAdminInviteCode['unavailableReasons']
}

export type CanvasAnnouncementStatus = 'PUBLISHED' | 'SCHEDULED' | 'OFFLINE'

export interface CanvasAnnouncementTag {
  id: string
  name: string
  color: string
  defaultAutoPopup: boolean
}

export interface CanvasAdminAnnouncement {
  maintenance?: { startsAt: string; endsAt: string }
  id: string
  title: string
  body: string
  tag: Omit<CanvasAnnouncementTag, 'defaultAutoPopup'> | null
  autoPopup: boolean
  publishedAt: string
  status: CanvasAnnouncementStatus
}

export interface CanvasAdminAnnouncementQuery {
  status?: string
  tagId?: string
  search?: string
  sortBy: 'publishedAt' | 'status'
  sortOrder: 'asc' | 'desc'
  page: number
  pageSize: number
}

// MODEL-NEWS-001: a base price as Cloud compares it; tokenRates for a price per million Tokens, points otherwise.
export interface CanvasModelNewsPrice {
  billingUnit: CanvasBillingUnit
  points: string | null
  tokenRates: Record<string, string> | null
}

export interface CanvasAdminModelNewsItem {
  id: string
  kind: 'NEW_MODEL' | 'NEW_SPEC' | 'PRICE_CHANGE'
  modelKey: string
  displayName: string
  combinationKey: string | null
  /** The specification's parameters; null for a new model or a specification no longer in the catalog. */
  parameters: Record<string, unknown> | null
  priceGroupName: string
  previousPrice: CanvasModelNewsPrice | null
  /** The price after a price change, or a new specification's price when it was detected. */
  currentPrice: CanvasModelNewsPrice | null
  occurredAt: string
  /** The model's 客户端提示 is off: customers get none of its news. */
  suppressed: boolean
}

export interface CanvasAdminModelNewsList extends CanvasPage<CanvasAdminModelNewsItem> {
  /** 上新提示: new models and specs become news; price changes are recorded either way. */
  announceNewModels: boolean
  visibleDays: number
}

export interface CanvasAnnouncementInput {
  title: string
  body: string
  tagId: string | null
  autoPopup: boolean
  /** null publishes now; a future time schedules it; omitted on edit keeps the time. */
  publishAt?: string | null
}

export interface CanvasAnnouncementRetention {
  visibleDays: number
  deleteAfterOfflineDays: 30 | 90 | null
  version: number | null
  effectiveAt: string | null
}

export interface CanvasCustomerPointSummary {
  availablePoints: string
  paidAvailablePoints: string
  bonusAvailablePoints: string
  debtPoints: string
  paidExpiryDays: number
  /** Usable points whose lots expire within 30 days, computed by Cloud. */
  expiringSoonPoints: string
}

/** 充值档位 (RECHARGE-TIERS-001): the customer contact, written in the admin in one language and shown as written. */
export interface CanvasRechargeContact {
  label: string
  value: string
  /** Decided by Cloud: link opens the https address, text is shown to copy. */
  kind: 'link' | 'text'
}

/** 在线购买 opens its https purchase link; 联系客服 has no link and shows the contact. */
export type CanvasRechargeTier =
  | { amountYuan: number; kind: 'PURCHASE'; purchaseUrl: string }
  | { amountYuan: number; kind: 'CONTACT'; purchaseUrl: null }

export type CanvasRechargeTierKind = CanvasRechargeTier['kind']

/** What the customer sees above the recharge code field; no tiers means the single purchase link is shown. */
export interface CanvasRechargeTiers {
  tiers: Array<
    CanvasRechargeTier & {
      /** Paid points the tier's code carries; null until an issuance rate is published. */
      points: string | null
    }
  >
  /** A percent such as "3" or "2.5"; "0" shows no fee. */
  serviceFeePercent: string
  contact: CanvasRechargeContact | null
}

export interface CanvasRechargeTiersSettings {
  tiers: CanvasRechargeTier[]
  serviceFeePercent: string
  contact: CanvasRechargeContact | null
  version: number | null
  effectiveAt: string | null
}

export interface CanvasRechargeTiersSettingsInput {
  tiers: CanvasRechargeTier[]
  serviceFeePercent: string
  contact: { label: string; value: string } | null
}

/** 维护预告 (MAINTENANCE-NOTICE-001) as an administrator edits it; times are ISO instants, null before they are set. */
export interface CanvasMaintenanceNoticeSettings {
  linkedAnnouncement?: CanvasAdminAnnouncement
  enabled: boolean
  startsAt: string | null
  endsAt: string | null
  leadHours: number
  note: string
  version: number | null
  effectiveAt: string | null
}

/** A save names the version it edits (null before the first one); Cloud refuses it when someone else saved meanwhile. */
export type CanvasMaintenanceNoticeSettingsInput = Omit<
  CanvasMaintenanceNoticeSettings,
  'version' | 'effectiveAt' | 'linkedAnnouncement'
> & { expectedVersion: number | null; announcement?: CanvasAnnouncementInput }

export interface CanvasRechargeCodeRedemptionResult {
  rechargeCodeId: string
  orderNumber: string
  redeemedAt: string
  purchasedPoints: string
  bonusPoints: string
  issuedLots: Array<{
    id: string
    type: 'PAID' | 'BONUS' | 'GRACE_BONUS'
    expiresAt: string | null
  }>
}

export interface CanvasCustomerRechargeRedemption {
  redeemedAt: string
  orderNumber: string
  currency: string
  listedAmountMinor: string
  issuedPaidPoints: string
  issuedBonusPoints: string
  status: 'REDEEMED'
}

export interface CanvasCustomerTaskOutputSummary {
  outputIndex: number
  executionStatus: string
  error: {
    code: string | null
    messages: Record<string, string> | null
    upstreamReason?: string | null
  } | null
}

export interface CanvasCustomerTaskAsset {
  assetId: string
  outputIndex: number
  mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO'
  mimeType: string
  sizeBytes: string
  availableUntil: string | null
  downloadPath: string
}

export interface CanvasCustomerTask {
  id: string
  displayNameSnapshot: string
  derivedExecutionStatus: string
  executionSummary: {
    expectedResults: number
    recordedResults: number
    acceptedResults: number
    processingResults: number
    succeededResults: number
    failedResults: number
    unknownResults: number
    resultsIncomplete: boolean
  }
  outputSummaries: CanvasCustomerTaskOutputSummary[]
  assets: CanvasCustomerTaskAsset[]
  settlementProgress: 'PENDING' | 'PROCESSING' | 'COMPLETED'
  customerBillingStatus: string
  allocatedPoints: string
  deductedPoints: string
  releasedPoints: string
  outstandingDebtPoints: string
  acceptedAt: string
}

export interface CanvasTaskAssetDownload {
  url: string
  expiresAt: string
  outputIndex: number
  mimeType: string
  sizeBytes: string
  sha256: string
}

export interface CanvasCatalogModel {
  id: string
  modelKey: string
  effectiveDisplayName: string
  catalogDefaultName: string
  catalog: Record<string, unknown>
  tags: CanvasModelTag[]
  iconKey: string | null
  iconColor: string | null
  badges: CanvasCatalogModelBadge[]
  parameterCombinations: Array<{
    id: string
    executionTargetId: string
    parameters: Record<string, unknown>
    billingDimensions: Record<string, unknown>
    billingUnit: CanvasBillingUnit
    tokenRates: Partial<CanvasTokenRateVector> | null
    points: string
    timeOfDaySchedule?: CanvasTimeOfDaySchedule
    inputSurcharge?: CanvasInputSurcharge
    baseInputSurcharge?: CanvasInputSurcharge
  }>
}

export interface CanvasCatalogModelBadge {
  name: string
  color: string
}

export interface CanvasClientPresentationBadge {
  id: string
  name: string
  color: string
}

export interface CanvasClientPresentationModel {
  modelKey: string
  capability:
    | 'image.generate'
    | 'video.generate'
    | 'chat.generate'
    | 'audio.generate'
  providerName: string
  displayName: string
  description: string
  tags: CanvasModelCategory[]
  customerVisible: boolean
  iconKey: string | null
  iconColor: string | null
  badgeIds: string[]
  /** null when the model has never been ordered. */
  position: number | null
}

export interface CanvasClientPresentationCategoryDefault {
  capability: CanvasClientPresentationModel['capability']
  /** null with untagged false means no default is set. */
  tagId: string | null
  /** The default is "no category". */
  untagged: boolean
}

export interface CanvasClientPresentation {
  revision: number
  badges: CanvasClientPresentationBadge[]
  /** Every category by name, including categories without models. */
  categories: CanvasModelCategory[]
  categoryOrders: Array<{
    capability: CanvasClientPresentationModel['capability']
    tagIds: string[]
  }>
  categoryDefaults: CanvasClientPresentationCategoryDefault[]
  models: CanvasClientPresentationModel[]
  iconVisibility: CanvasClientIconVisibility
}

/** Whether client pages show category icons and model icons. */
export interface CanvasClientIconVisibility {
  categories: boolean
  models: boolean
}

/** Category fields a publication creates or updates; an empty description clears it. */
export interface CanvasClientPresentationCategoryInput {
  name: string
  iconKey: string | null
  iconColor: string
  description: string | null
}

export interface CanvasClientPresentationPublicationRequest {
  expectedRevision: number
  models: Array<{
    modelKey: string
    /** Sent only when changed; omitted keeps the current name. */
    displayName?: string
    /** Sent only when changed; omitted keeps the current description. */
    description?: string
    iconKey: string | null
    iconColor: string | null
    badges: string[]
    /** The complete category list: category ids or new-category refs; omitted keeps the current categories. */
    tags?: string[]
  }>
  orders: Array<{
    capability: CanvasClientPresentationModel['capability']
    modelKeys: string[]
  }>
  badges: {
    created: Array<{ ref: string; name: string; color: string }>
    updated: CanvasClientPresentationBadge[]
    deletedIds: string[]
  }
  categories?: {
    created: Array<CanvasClientPresentationCategoryInput & { ref: string }>
    updated: Array<CanvasClientPresentationCategoryInput & { id: string }>
    deletedIds: string[]
  }
  categoryOrders?: Array<{
    capability: CanvasClientPresentationModel['capability']
    tagIds: string[]
  }>
  categoryDefaults?: CanvasClientPresentationCategoryDefault[]
  /** Sent only when changed; omitted keeps the current switches. */
  iconVisibility?: CanvasClientIconVisibility
}

export interface CanvasModelTag {
  id: string
  name: string
}

/** A model category with its client presentation. */
export interface CanvasModelCategory extends CanvasModelTag {
  /** null shows the default category icon. */
  iconKey: string | null
  iconColor: string
  /** Shown when the category is hovered, focused or selected. */
  description: string | null
}

/** Category presentation of the customer-visible models, given once beside the models. */
export interface CanvasCatalogCategories {
  categories: CanvasModelCategory[]
  /** Category ids of each generation type in the administrator order. */
  orders: Record<string, string[]>
  /** The category each generation type opens on: a category id or UNTAGGED. */
  defaults: Record<string, string>
}

/** Cloud `GET /v1/catalog/snapshot`: the models of `/v1/catalog` and their category presentation. */
export interface CanvasCatalogSnapshot {
  models: CanvasCatalogModel[]
  categories: CanvasCatalogCategories
  iconVisibility: CanvasClientIconVisibility
}

/**
 * Cloud `GET /v1/catalog/metrics`: each visible model's last 24 hours (MODEL-CARD-HEALTH-001). Customer-caused failures,
 * pending results and successes released after the timeout count on neither side; `hours[i]` is [from + i h, from + (i + 1) h).
 */
export interface CanvasCatalogMetrics {
  asOf: string
  from: string
  to: string
  items: Array<{
    modelKey: string
    successRatePercent: number | null
    averageDurationSeconds: number | null
    hours: Array<{ succeeded: number; failed: number }>
  }>
}

export interface CanvasAdminModelTag extends CanvasModelTag {
  modelCount: number
  modelKeys: string[]
}

export interface CanvasAdminWorkspace {
  principal: { principalId: string; principalType: 'PLATFORM_ADMIN' }
  customers: CanvasAdminCustomerPointBalance[]
  channels: Array<{
    id: string
    providerName: string
    code: string
    version: number
    status: string
    protocolAdapter: string
    upstreamModel: string
    effectiveAt: string | null
  }>
  prices: Array<{
    id: string
    modelKey: string
    displayNameSnapshot: string
    priceGroupCode: string
    priceGroup: string
    combinationKey: string
    normalizedParameters: Record<string, unknown>
    version: number
    status: string
    points: string
    baseRatePointsPerRmb: string
    targetMarginRate: string
    successProbability: string
    kTheoryRmb: string
    kActualRmb: string | null
    kPricingRmb: string
    riskBufferRmb: string
    breakEvenPoints: string
    targetMarginPoints: string
    pricingAssumptionsSnapshot: Record<string, unknown>
    createdByPrincipalId: string
    approvedByPrincipalId: string | null
    createdAt: string
    approvedAt: string | null
    effectiveAt: string | null
  }>
  pricePromotions: Array<{
    id: string
    version: number
    status: 'APPROVED' | 'ACTIVE' | 'STOPPED' | 'EXPIRED'
    sourcePriceVersionId: string
    modelKey: string
    displayNameSnapshot: string
    priceGroupCode: string
    priceGroup: string
    combinationKey: string
    basePoints: string
    specialPoints: string
    expectedContributionRate: string
    campaignBudgetMinor: string | null
    maxExpectedLossMinor: string | null
    maxParticipants: string | null
    usedBudgetMinor: string
    usedExpectedLossMinor: string
    participants: string
    approvalReason: string
    startsAt: string
    endsAt: string
    createdAt: string
    approvedAt: string | null
    effectiveAt: string | null
  }>
  refunds: Array<{
    id: string
    refundReference: string
    customerConfirmationReference: string | null
    orderNumber: string
    status: string
    cashAmountMinor: string
    pointsRequested: string
    pointsClawedBack: string
    pointsOutstanding: string
    recoveryStatus: string | null
    createdAt: string
  }>
  executorWorkers: Array<{
    queueName: string
    mode: 'MOCK' | 'REAL'
    workerId: string
    status: 'RUNNING' | 'STOPPING' | 'STOPPED'
    credentialsConfigured: boolean
    startedAt: string
    heartbeatAt: string
    leaseExpiresAt: string
  }>
  reconciliationTasks: Array<{
    id: string
    displayNameSnapshot: string
    executionStatus: string
    customerBillingStatus: string
    providerReconcileStatus: string
    executionOrigin: 'MOCK' | 'REAL' | null
    upstreamTaskId: string | null
    acceptedAt: string
  }>
  recentTasks: Array<{
    id: string
    customerId: string
    customerName: string
    displayNameSnapshot: string
    quotedPoints: string
    settledPoints?: string
    executionStatus: string
    customerBillingStatus: string
    providerReconcileStatus: string
    executionOrigin: 'MOCK' | 'REAL' | null
    upstreamTaskId: string | null
    acceptedAt: string
    completedAt: string | null
  }>
}

export interface CanvasAuditEventPage {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  total: number
  items: Array<{
    id: string
    occurredAt: string
    service: string
    environment: string
    category: string
    action: string
    outcome: 'SUCCESS' | 'FAILURE' | 'DEFERRED'
    severity: 'INFO' | 'WARN' | 'ERROR'
    actorPrincipalId: string | null
    actorType: string
    actorUsername: string | null
    requestId: string | null
    traceId: string | null
    resourceType: string
    resourceId: string | null
    resourceKey: string | null
    reasonCode: string | null
    publicMetadata: Record<string, unknown>
  }>
  resolvedNames: CanvasAuditResolvedNames
}

type CanvasAuditNameMap = Record<string, string>

/** Readable names for the IDs on one page, keyed by ID; IDs whose rows no longer exist are absent. */
export interface CanvasAuditResolvedNames {
  customers: CanvasAuditNameMap
  customerModels: CanvasAuditNameMap
  agents: CanvasAuditNameMap
  rechargeOrders: CanvasAuditNameMap
  priceGroups: CanvasAuditNameMap
  modelTags: CanvasAuditNameMap
  promotionVersions: Record<
    string,
    { activityName: string | null; modelName: string | null }
  >
  campaignGrantPlans: Record<string, { activityName: string | null }>
  priceVersions: Record<
    string,
    { modelName: string | null; priceGroupName: string | null }
  >
  providerRateVersions: CanvasAuditNameMap
  providers: CanvasAuditNameMap
  inviteCodes: CanvasAuditNameMap
  rechargeCodes: CanvasAuditNameMap
  rechargeCodeBatches: CanvasAuditNameMap
  principals: CanvasAuditNameMap
}

export type CanvasAuditActorScope = 'ADMIN' | 'SYSTEM' | 'CUSTOMER' | 'ALL'

export interface CanvasAuditEventQuery {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  actorScope?: CanvasAuditActorScope
  action?: string
  customerId?: string
  from?: string
  to?: string
  sortOrder?: 'asc' | 'desc'
}

export interface CanvasPointIssuanceRateVersion {
  id: string
  version: number
  status: 'DRAFT' | 'APPROVED' | 'PUBLISHED' | 'RETIRED'
  pointsPerRmb: string
  decisionSummary: string
  evidenceRefs: string[]
  createdByPrincipalId: string
  approvedByPrincipalId: string | null
  createdAt: string
  approvedAt: string | null
  effectiveAt: string | null
}

export interface CanvasTaskPolicySettings {
  quoteTtlSeconds: number
  quoteTtlVersion: number | null
  quoteTtlEffectiveAt: string | null
  bonusFailureGraceDays: number
  bonusFailureGraceVersion: number | null
  bonusFailureGraceEffectiveAt: string | null
  paidExpiryDays: number
  paidExpiryVersion: number | null
  paidExpiryEffectiveAt: string | null
}

export interface CanvasExecutionTargetPricingCoverage {
  priceGroupId: string
  priceGroupCode: string
  priceGroupName: string
  requiredCount: number
  pricedCount: number
  complete: boolean
  customerVisible: boolean
  invisibleReasons: string[]
  pricedCombinationIds: string[]
  missingCombinationIds: string[]
}

export interface CanvasAdminTestingModel {
  id: string
  modelKey: string
  catalogSource: 'BUNDLE' | 'ADMIN_EDIT' | 'ADMIN_NEW' | 'ADMIN_COPY'
  copiedFromModelKey: string | null
  tags: CanvasModelTag[]
  executionTargets: Array<{
    id: string
    upstreamModelId: string
    enabled: boolean
    presentationVersion: number | null
    effectiveEnabled: boolean
    blockingReasons: string[]
    customerVisible: boolean
    pricingComplete: boolean
    pricingCoverage: CanvasExecutionTargetPricingCoverage[]
    parameterCombinations: Array<{
      id: string
      key: string
      label: string
      normalizedParameters: Record<string, unknown>
      enabled: boolean
      /** False when an administrator disabled this specification. */
      controlEnabled: boolean
    }>
  }>
  version: number
  effectiveDisplayName: string
  catalogDefaultName: string
  description: string
  resourceEnabled: boolean
  modelDisabled: boolean
  /** The model key's current control: its version, which a restore names, and why it disabled the model. */
  modelControl: { version: number; disabledReason: string | null }
  presentationVersion: number | null
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED'
  customerVisible: boolean
  pricedTargets: number
  totalTargets: number
  provider: { id: string; code: string; name: string }
  binding: {
    status: 'BOUND' | 'UNBOUND'
    credentialGroupId: string | null
    credentialGroupName: string | null
    credentialGroupVersionId: string | null
    credentialGroupVersion: number | null
  }
  billingUnit: CanvasBillingUnit | null
  billingUnits: CanvasBillingUnit[]
  publicCatalogSnapshot: Record<string, unknown>
  parameterCombinations: Array<{
    id: string
    key: string
    enabled: boolean
    controlEnabled: boolean
    normalizedParameters: Record<string, unknown>
    billingDimensionsSnapshot: Record<string, unknown>
  }>
  pricingTargets: Array<{
    priceGroupId: string
    priceGroupCode: string
    priceGroupName: string
    priceGroupVersion: number
    parameterCombinationId: string
    combinationKey: string
    priced: boolean
    priceVersionId: string | null
    priceVersion: number | null
    points: string | null
  }>
  createdAt: string
  effectiveAt: string | null
}

export type CanvasModelPricingFailureChargePolicy =
  | { mode: 'NONE' }
  | { mode: 'SAME_AS_SUCCESS' }
  | { mode: 'FIXED'; nativeAmount: string; normalizedAmountMinor?: string }

export type CanvasTokenCategoryAssumptions = Partial<
  Record<
    CanvasTokenCategory,
    {
      otherVariableCostRmb: string
      riskBufferRmb: string
    }
  >
>

export interface CanvasModelPricingQuestionnaire {
  targetMarginRate: string | null
  successProbability: string
  successfulTaskCostRmb: string | null
  failedUnrecoverableCostRmb: string | null
  otherVariableCostRmb: string | null
  riskBufferRmb: string
  decisionSummary: string
  evidenceRefs: string[]
  tokenCategoryAssumptions?: CanvasTokenCategoryAssumptions | null
}

export interface CanvasModelPricingCalculation {
  baseRatePointsPerRmb: string
  kTheoryRmb: string
  kPricingRmb: string
  breakEvenPointsCeil: string
  targetMarginPointsCeil: string
  actualMarginRate?: string | null
}

/**
 * A Token spec's time-of-day multiplier schedule, in the Provider's time zone (Cloud TimeOfDaySchedule). Days are ISO
 * weekdays (1 = Monday); an end before the start runs into the next day; uncovered time is priced at 1.
 */
export interface CanvasTimeOfDaySchedule {
  schemaVersion: 1
  timeZone: string
  rules: Array<{
    days: number[]
    start: string
    end: string
    multiplier: string
  }>
}

export interface CanvasModelPricingProviderRate {
  /** The spec's published time-of-day schedule; null without one. */
  timeOfDaySchedule?: CanvasTimeOfDaySchedule | null
  billingUnit: CanvasBillingUnit
  nativeAmount: string
  tokenRates: CanvasModelPricingTokenRateVector | null
  currency: string
  exchangeRateSnapshot: { rate: string; source: string; asOf: string }
  normalizedAmountMinor: string
  normalizedTokenRates: CanvasModelPricingTokenRateVector | null
  failureChargePolicy: CanvasModelPricingFailureChargePolicy
  id?: string
  version?: number
  status?: string
  decisionSummary?: string
  effectiveAt?: string | null
  /** Unified publication of a scheduled cost; null for a legacy schedule. */
  publicationId?: string | null
}

export interface CanvasModelPricingPriceSnapshot {
  inputMode: 'POINTS' | 'CNY' | null
  billingUnit: CanvasBillingUnit
  points: string
  tokenRates: CanvasModelPricingTokenRateVector | null
  inputSurcharge?: CanvasInputSurcharge | null
  /** The surcharge setting and its three CNY amounts as published. */
  originalSurchargeCny?: {
    setting: CanvasInputSurchargeSetting
    providerCny: CanvasInputSurchargeCny
    inviterDisplayPriceCny: CanvasInputSurchargeCny
    customerPriceCny: CanvasInputSurchargeCny
  } | null
  questionnaire: CanvasModelPricingQuestionnaire
  calculation?: CanvasModelPricingCalculation
  cnyCalculation?: {
    providerSuccessPriceCny: CanvasModelPricingCnyValue
    inviterDisplayPriceCny?: CanvasModelPricingCnyValue
    customerPriceCny: CanvasModelPricingCnyValue
    inviterMinusProviderCny?: CanvasModelPricingCnyValue
    customerMinusInviterCny?: CanvasModelPricingCnyValue
    actualMarginRate: CanvasModelPricingCnyValue
    fullCostCny: CanvasModelPricingCnyValue
    canPublish: boolean
  }
  originalCnyValues?: {
    providerSuccessPriceCny: CanvasModelPricingCnyValue | null
    inviterDisplayPriceCny: CanvasModelPricingCnyValue | null
    customerPriceCny: CanvasModelPricingCnyValue | null
  }
  id?: string
  version?: number
  status?: string
  effectiveAt?: string | null
  providerRateVersionId?: string | null
  /** Unified publication of a scheduled price; null for a legacy schedule. */
  publicationId?: string | null
  originalInput:
    | {
        inputMode: 'POINTS'
        billingUnit: CanvasBillingUnit
        priceVersionId: string
        priceVersion: number
        providerRateVersionId: string
        providerRateVersion: number
        providerRate: {
          nativeAmount: string
          tokenRates: CanvasModelPricingTokenRateVector | null
          currency: string
          exchangeRateSnapshot: { rate: string; source: string; asOf: string }
          failureChargePolicy: CanvasModelPricingFailureChargePolicy
        }
        points: string
        tokenRates: CanvasModelPricingTokenRateVector | null
        targetMarginRate: string
        successProbability: string
        otherVariableCostRmb: string
        riskBufferRmb: string
        tokenCategoryAssumptions: CanvasTokenCategoryAssumptions | null
      }
    | {
        inputMode: 'CNY'
        billingUnit: CanvasBillingUnit
        priceVersionId: string
        priceVersion: number
        providerRateVersionId: string
        providerRateVersion: number
        providerSuccessPriceCny: CanvasModelPricingCnyValue
        inviterDisplayPriceCny?: CanvasModelPricingCnyValue
        customerPriceCny: CanvasModelPricingCnyValue
      }
    | null
  restorationError: {
    code: 'INCOMPLETE_PRICING_INPUT_SNAPSHOT' | 'INVALID_PRICING_INPUT_MODE'
    missingFields: string[]
  } | null
  assumptions?: {
    schemaVersion: number
    billingContractVersion: number
    billingUnit: CanvasBillingUnit
    tokenRates: CanvasModelPricingTokenRateVector | null
    tokenCategoryRisks: CanvasTokenCategoryRisk[]
    tokenCategoryAssumptions?: CanvasTokenCategoryAssumptions | null
    sourcePriceVersionId: string | null
    pointIssuanceRateConfigVersionId: string
    pointIssuanceRateVersion: number
    targetMarginRate: string
    successfulTaskCostRmb: string
    failedUnrecoverableCostRmb: string
    otherVariableCostRmb: string
    decisionSummary: string
    evidenceRefs: string[]
  }
}

export type CanvasModelPricingCnyValue =
  | string
  | CanvasModelPricingTokenRateVector

export interface CanvasModelPricingCnyScope {
  parameterCombinationId: string
  providerSuccessPriceCny: CanvasModelPricingCnyValue
  providerSurchargeCny?: CanvasInputSurchargeCny
  /** Sent only when the schedule changes: null removes it; omitted keeps the published one. */
  timeOfDaySchedule?: CanvasTimeOfDaySchedule | null
  /** SEED-AUDIO-005, sent only when the spec's hold rule changes: null returns to the Catalog's; omitted keeps the published one. */
  holdRule?: HoldRule | null
  prices: Array<{
    priceGroupId: string
    sourcePriceVersionId?: string
    inviterDisplayPriceCny: CanvasModelPricingCnyValue
    customerPriceCny: CanvasModelPricingCnyValue
    inviterSurchargeCny?: CanvasInputSurchargeCny
    customerSurchargeCny?: CanvasInputSurchargeCny
  }>
}

// INPUT-ASSET-BILLING-001: reference-material surcharges. A reference video tier by its short edge.
export interface CanvasReferenceVideoTier {
  name: string
  maxShortEdgePx: number
}
/** How a price charges reference materials, chosen on the pricing page. */
export interface CanvasInputSurchargeSetting {
  video?:
    | { basis: 'OUTPUT_QUALITY' }
    | { basis: 'OUTPUT_SECONDS' }
    | { basis: 'INPUT_TIER'; tiers: CanvasReferenceVideoTier[] }
  image?: { freeCount: number }
}
/** One CNY amount per surcharge item: video per second (one, or one per tier name), image per image. */
export interface CanvasInputSurchargeCny {
  video?: string | Record<string, string>
  image?: string
}
/**
 * A price's surcharge in points: video per second (of the reference video, or of the generated video for
 * OUTPUT_SECONDS), image per image beyond the free count.
 */
export interface CanvasInputSurcharge {
  video?:
    | { basis: 'OUTPUT_QUALITY'; points: string }
    | { basis: 'OUTPUT_SECONDS'; points: string }
    | {
        basis: 'INPUT_TIER'
        tiers: Array<CanvasReferenceVideoTier & { points: string }>
      }
  image?: { freeCount: number; points: string }
}

export interface CanvasModelPricingModel {
  id: string
  modelKey: string
  effectiveDisplayName: string
  catalogDefaultName: string
  capability: string
  status: string
  billingUnit: CanvasBillingUnit | null
  billingUnitState: 'UNPRICED' | 'CONSISTENT' | 'MIXED'
  // A copied model before its first price: how the source is billed, with no amount.
  copiedPricingStructure?: {
    billingUnit: CanvasBillingUnit | null
    timeOfDaySchedule: CanvasTimeOfDaySchedule | null
  } | null
  publishedBillingUnits: CanvasBillingUnit[]
  allowedBillingUnits: CanvasBillingUnit[]
  // Set when one Provider call always returns this many results; a REQUEST
  // price then covers the whole batch.
  fixedRequestBatchSize?: number | null
  // A Token-billed image: per million Tokens one price for the whole model, published for every spec.
  oneTokenPrice?: boolean
  // The keys its Token prices list: each category, and "category@n" for every further input tier.
  tokenCategories: CanvasTokenRateKey[]
  // A text model's input tiers (Catalog inputTiers); null without tiers.
  inputTiers?: number[] | null
  // The published surcharge setting and what the model can be charged for (INPUT-ASSET-BILLING-001).
  inputSurcharge?: {
    setting: CanvasInputSurchargeSetting | null
    availability: {
      video: boolean
      image: boolean
      defaultReferenceVideoTiers: CanvasReferenceVideoTier[]
    }
  }
  combinations: Array<{
    id: string
    key: string
    parameters: Record<string, unknown>
    enabled: boolean
  }>
  hasPublishedPricing: boolean
}

export interface CanvasModelPricingWorkspace {
  models: CanvasModelPricingModel[]
  priceGroups: Array<{ id: string; code: string; internalName: string }>
}

export interface CanvasModelPricingDetail {
  model: CanvasModelPricingModel
  priceGroups: CanvasModelPricingWorkspace['priceGroups']
  pricingScopes: Array<{
    parameterCombinationId: string
    combinationKey: string
    parameters: Record<string, unknown>
    enabled: boolean
    /** False when an administrator disabled this specification; it stays priceable. */
    controlEnabled: boolean
    /** SEED-AUDIO-005: what a spec of a model that holds seconds holds by from its Catalog entry; null for other models. */
    catalogHoldRule?: HoldRule | null
    /** The spec's own published hold rule, replacing the Catalog's; null when it holds by the Catalog's. */
    holdRule?: HoldRule | null
    currentProviderRate: CanvasModelPricingProviderRate | null
    scheduledProviderRate: CanvasModelPricingProviderRate | null
    originalProviderSuccessPriceCny?: CanvasModelPricingCnyValue | null
    prices: Array<{
      priceGroupId: string
      priceGroupCode: string
      priceGroupName: string
      current: CanvasModelPricingPriceSnapshot | null
      scheduled: CanvasModelPricingPriceSnapshot | null
    }>
  }>
}

export interface CanvasModelPricingPreviewPrice {
  priceGroupId: string
  action: 'KEEP' | 'SET'
  current: CanvasModelPricingPriceSnapshot | null
  proposed: CanvasModelPricingPriceSnapshot | null
  calculation: CanvasModelPricingCalculation | null
  changed: boolean
}

export interface CanvasModelPricingPreview {
  id: string
  expiresAt: string
  customerModelId: string
  billingUnit: CanvasBillingUnit
  effectiveAt: string
  inputMode: 'POINTS' | 'CNY'
  effectiveMode: 'IMMEDIATE' | 'SCHEDULED'
  pointIssuanceRate: { id: string; version: number; pointsPerRmb: string }
  unitChange: {
    from: CanvasBillingUnit | null
    to: CanvasBillingUnit
    changed: boolean
  }
  scopes: Array<{
    parameterCombinationId: string
    combinationKey: string
    parameters: Record<string, unknown>
    currentProviderRate: CanvasModelPricingProviderRate | null
    proposedProviderRate: CanvasModelPricingProviderRate
    costChanged: boolean
    prices: CanvasModelPricingPreviewPrice[]
  }>
  conflicts: Array<{
    code: string
    parameterCombinationId?: string
    priceGroupId?: string
    categories?: CanvasTokenCategory[]
    message: string
  }>
  canPublish: boolean
}

export interface CanvasModelPricingCnyCalculationIdentity {
  requestHash: string
  calculationVersion: string
  customerModelId: string
  customerModelVersion: number
  pointIssuanceRateConfigVersionId: string
  pointIssuanceRateVersion: number
  scopes: Array<{
    parameterCombinationId: string
    providerRateVersionId: string | null
    providerRateVersion: number | null
    prices: Array<{
      priceGroupId: string
      sourcePriceVersionId: string | null
      sourcePriceVersion: number | null
    }>
  }>
}

export type CanvasModelPricingCnyCalculation = Omit<
  CanvasModelPricingPreview,
  'id' | 'expiresAt' | 'scopes'
> & {
  calculatedAt: string
  inputIdentity: CanvasModelPricingCnyCalculationIdentity
  scopes: Array<{
    parameterCombinationId: string
    providerRateVersionId: string | null
    providerRateVersion: number | null
    prices: Array<{
      priceGroupId: string
      sourcePriceVersionId: string | null
      sourcePriceVersion: number | null
      normalizedPoints: string
      normalizedTokenRates: CanvasModelPricingTokenRateVector | null
      inputSurcharge?: CanvasInputSurcharge | null
      /** Per surcharge item ("video", "video:<tier>", "image"): its points and the differences between the three prices. */
      surchargeCalculations?: Record<
        string,
        {
          points: string
          inviterMinusProviderCny: string
          customerMinusInviterCny: string
        }
      > | null
      inviterMinusProviderCny: CanvasModelPricingCnyValue
      customerMinusInviterCny: CanvasModelPricingCnyValue
      fullCostCny: CanvasModelPricingCnyValue
      actualMarginRate: CanvasModelPricingCnyValue
      canPublish: boolean
      fieldErrors: Array<{
        field: 'inviterDisplayPriceCny' | 'customerPriceCny'
        reason: string
        parameterCombinationId: string
        priceGroupId: string
        tokenCategories?: CanvasTokenCategory[]
      }>
    }>
  }>
  fieldErrors: Array<{
    field: 'inviterDisplayPriceCny' | 'customerPriceCny'
    reason: string
    parameterCombinationId: string
    priceGroupId: string
    tokenCategories?: CanvasTokenCategory[]
  }>
}

export interface CanvasModelPricingLegacyFacts {
  id: string
  version: number
  status: string
  billingUnit: CanvasBillingUnit
  nativeAmount?: string
  tokenRates: CanvasModelPricingTokenRateVector | null
  currency?: string
  exchangeRateSnapshot?: { rate: string; source: string; asOf: string }
  normalizedAmountMinor?: string
  normalizedTokenRates?: CanvasModelPricingTokenRateVector | null
  failureChargePolicy?: CanvasModelPricingFailureChargePolicy
  points?: string
  questionnaire?: CanvasModelPricingQuestionnaire
  calculation?: CanvasModelPricingCalculation
  effectiveAt: string
  providerRateVersionId?: string | null
}

export interface CanvasModelPricingPublicationResult {
  id: string
  customerModelId: string
  version: number
  status: 'APPROVED' | 'PUBLISHED' | 'CANCELLED'
  effectiveAt: string
  inputMode: 'POINTS' | 'CNY'
  effectiveMode: 'IMMEDIATE' | 'SCHEDULED'
  billingUnit: CanvasBillingUnit
  providerRateVersionIds: string[]
  priceVersionIds: string[]
  changed: { cost: boolean; price: boolean }
}

export interface CanvasModelPricingPublication {
  id: string
  customerModelId: string
  customerModelVersion: number
  modelKey: string
  displayNameSnapshot: string
  version: number
  source: 'UNIFIED' | 'LEGACY_PROVIDER_RATE' | 'LEGACY_PRICE'
  status:
    | 'SCHEDULED'
    | 'CANCELLED'
    | 'CURRENT'
    | 'PARTIALLY_CURRENT'
    | 'SUPERSEDED'
  change: 'INITIAL' | 'COST' | 'PRICE' | 'COST_AND_PRICE' | 'UNIT' | 'SURCHARGE'
  /** Unified publications: why Cloud cancels the schedule only as a whole; null when single scopes may be cancelled. */
  wholeCancellation?: 'UNIT' | 'SURCHARGE' | 'SHARED_SURCHARGE' | null
  effectiveAt: string
  billingUnit: CanvasBillingUnit
  createdAt: string
  decisionSummary: string
  scopeSummary: Array<{
    combinationId: string
    combinationKey: string
    parameters: Record<string, unknown>
    priceGroupId: string | null
    changeKind: string
    providerRateVersionId: string | null
    priceVersionId: string | null
    rateCurrent: boolean | null
    priceCurrent: boolean | null
    /** Unified entries: the item's own status; CANCELLED once its scope or the publication was cancelled. */
    status?: 'SCHEDULED' | 'CANCELLED' | 'CURRENT' | 'SUPERSEDED' | null
  }>
  preview: CanvasModelPricingPreview | null
  before?: CanvasModelPricingLegacyFacts | null
  after?: CanvasModelPricingLegacyFacts | null
  beforeUnavailableReason?:
    | 'LEGACY_SOURCE_NOT_RECORDED'
    | 'SOURCE_PRICE_VERSION_UNAVAILABLE'
  actor: { principalId: string; displayName: string; principalType: string }
}

export interface CanvasModelPricingHistory extends CanvasPage<CanvasModelPricingPublication> {}

export interface CanvasPriceGroupVersion {
  id: string
  code: string
  internalName: string
  version: number
  status: 'DRAFT' | 'APPROVED' | 'PUBLISHED' | 'RETIRED'
  createdAt: string
  approvedAt: string | null
  effectiveAt: string | null
}

export interface CanvasAdminCustomerPointBalance {
  customerId: string
  username: string | null
  emailMasked: string | null
  status: 'ACTIVE' | 'SUSPENDED' | 'CLOSED'
  isAgent: boolean
  agentStatus: 'ACTIVE' | 'DISABLED' | null
  availablePoints: string
  paidAvailablePoints: string
  bonusAvailablePoints: string
  debtPoints?: string
  netAvailablePoints?: string
  currentPriceGroupId?: string | null
  createdAt?: string
}

/** One customer's header; the list rows hold the same facts. */
export interface CanvasAdminCustomer extends CanvasAdminCustomerPointBalance {
  /** The agent whose invite code activated the customer; `customerId` is the agent's own customer record. */
  referralAgent: {
    principalId: string
    customerId: string | null
    username: string | null
  } | null
}

/** A row of the administrator customer list (CUSTOMER-AGENT-RECHARGE-001). */
export interface CanvasAdminCustomerListItem extends CanvasAdminCustomer {
  /** The New API user ID. */
  userId: string
  /** Points bought with recharge codes; Bonus and point returns do not change it. */
  rechargedPoints: string
  /** Bonus points ever granted, used or not. */
  grantedBonusPoints: string
  /** Dates within the page's `recentDays` on which the customer submitted a task. */
  activeDays: string[]
}

export interface CanvasAdminCustomerPage extends CanvasPage<CanvasAdminCustomerListItem> {
  /** Today and the six days before it as Beijing dates, oldest first. */
  recentDays: string[]
}

export interface CanvasAdminRechargeOrder {
  id: string
  orderNumber: string
  customerId: string | null
  customerName: string | null
  customerEmailMasked: string | null
  status: string
  currency: string
  listedAmountMinor: string
  rechargeCodeMask: string | null
  rechargeCodeStatus: string | null
  expectedPaidPoints: string
  purchasedPoints: string
  originalPaidPoints: string
  correctedPaidPoints: string
  issuedPaidPoints: string
  issuedBonusPoints: string
  availablePaidPoints: string
  availableBonusPoints: string
  pointReturnCount: number
  returnedPoints: string
  returnedReferenceAmountMinor: string
  remainingCorrectionPoints: string
  eligibleForPaidCorrection: boolean
  paidCorrectionIneligibleReason: string | null
  createdAt: string
  redeemedAt: string | null
}

export interface CanvasPage<T> {
  page: number
  pageSize: number
  total: number
  items: T[]
}

export interface CanvasPointLedgerItem {
  id: string
  pointLotId: string
  eventType:
    | 'ISSUE'
    | 'FREEZE'
    | 'SETTLE'
    | 'RELEASE'
    | 'EXPIRE'
    | 'CLAWBACK'
    | 'ADJUSTMENT_DEBIT'
    | 'POINT_RETURN'
    | 'TRANSFER_OUT'
    | 'TRANSFER_IN'
    | 'DEBT_REPAYMENT'
  eventPoints: string
  remainingDelta: string
  reservedDelta: string
  availableDelta: string
  taskId: string | null
  taskOutputId: string | null
  outputIndex: number | null
  refundLinkId: string | null
  pointReturnId: string | null
  rechargeOrderId: string | null
  rechargeOrderNumber: string | null
  reason: string | null
  occurredAt: string
}

export interface CanvasOrderPointReturnPreview {
  rechargeOrderId: string
  orderNumber: string
  customerId: string
  currency: string
  originalOrderAmountMinor: string
  originalPurchasedPoints: string
  availablePaidPoints: string
  cumulativeReturnedPoints: string
  cumulativeReferenceAmountMinor: string
  returnPoints: string
  referenceAmountMinor: string
  remainingAvailablePaidPoints: string
}

export interface CanvasOrderPointReturnRecord {
  id: string
  rechargeOrderId: string
  customerId: string
  points: string
  referenceAmountMinor: string
  currency: string
  actorName: string | null
  reason: string
  createdAt: string
}

export interface CanvasOrderPointReturn extends CanvasOrderPointReturnPreview {
  id: string
  ledgerGroupId: string
  createdAt: string
  allocations: Array<{
    pointLotId: string
    pointLedgerId: string
    points: string
    expiresAt: string | null
  }>
}

export interface CanvasAdminCustomerTask {
  id: string
  displayNameSnapshot: string
  quotedPoints: string
  allocatedPoints: string
  settledPoints: string
  releasedPoints: string
  executionStatus: string
  customerBillingStatus: string
  providerReconcileStatus: string
  debtPoints?: string
  repaidDebtPoints?: string
  outstandingDebtPoints?: string
  outputSummaries?: Array<{
    id?: string
    outputIndex: number
    executionStatus: string
    billingStatus: string
    quotedPoints: string
    settledPoints: string | null
    completedAt?: string | null
    billingFinalizedAt?: string | null
    error?: {
      code?: string | null
      messages?: Record<string, string> | null
      upstreamReason?: string | null
    } | null
  }>
  upstreamTaskId: string | null
  acceptedAt: string
  completedAt: string | null
}

/** The status administrators read (Cloud AdminTaskExecutionStatus). */
export type CanvasAdminTaskStatus =
  | 'QUEUED'
  | 'GENERATING'
  | 'DOWNLOAD_RETRYING'
  | 'UNKNOWN'
  | 'SUCCEEDED'
  | 'PARTIAL_SUCCESS'
  | 'CONFIRMED_FAILED'
  | 'NOT_RETRIEVED'

export interface CanvasAdminTaskLog {
  modelKey: string
  providerName: string
  channelCode: string
  upstreamModelId: string
  id: string
  customerId: string
  customerName: string | null
  customerModelId: string
  displayNameSnapshot: string
  outputSummaries: CanvasTaskOutputSummary[]
  derivedExecutionStatus: CanvasAdminTaskStatus
  executionSummary: CanvasTaskExecutionSummary
  settlementProgress: string
  customerBillingStatus: string
  settledPoints: string | null
  outstandingDebtPoints: string | null
  acceptedAt: string
  completedAt: string | null
  /** The last Provider task ID the task received; a task recorded before its calls were kept has only this one. */
  upstreamTaskId: string | null
  upstreamTasks: CanvasAdminTaskUpstreamTask[]
}

/**
 * A Provider task ID the task's submissions received, with the result positions submitted under it; Cloud lists them by
 * the latest submission that received each, so the last one covering a position is its latest submission.
 */
export interface CanvasAdminTaskUpstreamTask {
  upstreamTaskId: string
  outputIndices: number[]
  /** The positions whose latest submission received this ID. */
  latestOutputIndices: number[]
}

export interface CanvasTaskOutputSummary {
  id: string
  outputIndex: number
  quotedPoints: string
  settledPoints: string | null
  executionStatus: string
  billingStatus: string
  error: {
    code?: string | null
    messages?: Record<string, string> | null
    upstreamReason?: string | null
  } | null
  completedAt: string | null
  billingFinalizedAt: string | null
}

export type CanvasAdminTaskUpstreamFilter = 'present' | 'absent'
export type CanvasAdminTaskFailureReason =
  | 'PROVIDER_OUTPUT_TOO_LARGE'
  | 'RETRY_EXHAUSTED'
  | 'PROVIDER_OUTPUT_MISSING'

export interface CanvasAdminTaskLogQuery {
  providerName?: string
  channelCode?: string
  taskId?: string
  customer?: string
  modelKey?: string
  outcome?: 'FAILED_OR_PENDING'
  derivedExecutionStatus?: CanvasAdminTaskStatus
  settlementProgress?: string
  upstreamTaskId?: string
  /** A result still running or of unknown outcome was submitted with (present) or without (absent) a provider task ID. */
  upstreamTask?: CanvasAdminTaskUpstreamFilter
  /** Only tasks with an unfinished result still frozen; with `upstreamTask`, both apply to the same result. */
  frozenResultsOnly?: boolean
  credentialGroupId?: string
  failureReason?: CanvasAdminTaskFailureReason
  /** Tasks with a provider call that received a status the interface template does not list. */
  unrecognizedStatus?: 'present'
  /** Tasks waiting after a platform error until they are tried again. */
  platformIssue?: 'present'
  billingStatus?: string
  executionOrigin?: 'REAL' | 'MOCK'
  from?: string
  to?: string
  sortBy:
    | 'customer'
    | 'taskId'
    | 'derivedExecutionStatus'
    | 'settledPoints'
    | 'acceptedAt'
    | 'completedAt'
  sortOrder: 'asc' | 'desc'
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
}

export type CanvasModelMonitoringWindow = 'hour' | 'day' | 'week' | 'custom'

/** Pending: unknown results and successes released after the timeout; failures = failed + pending. */
export interface CanvasModelMonitoringStats {
  succeeded: number
  failed: number
  pending: number
  processing: number
  determined: number
  failures: number
  failureRate: number | null
}

export interface CanvasModelMonitoringOverviewQuery {
  window: CanvasModelMonitoringWindow
  from?: string
  to?: string
  capability?: string
  providerId?: string
  tagId?: string
  untagged?: true
  search?: string
  modelKey?: string
  page: number
  pageSize: 5 | 10 | 20 | 30 | 40 | 50 | 100
  sortBy: 'failures' | 'failureRate' | 'name'
  sortOrder?: 'asc' | 'desc'
}

export type CanvasModelHealthStatus = 'off' | 'thin' | 'bad' | 'watch' | 'ok'

export interface CanvasModelMonitoringThresholds {
  watchRate: number
  badRate: number
  minDetermined: number
}

export interface CanvasModelMonitoringOverview {
  window: CanvasModelMonitoringWindow
  from: string
  to: string
  bucketSeconds: number
  page: number
  pageSize: number
  total: number
  thresholds: CanvasModelMonitoringThresholds
  /** Over every filtered model, not only the page. */
  totals: {
    models: number
    bad: number
    watch: number
    determined: number
    failed: number
    pending: number
    pendingFrozen: number
    pendingUnqueryable: number
    /** Customer-caused failures, outside every failure rate. */
    customerCaused: number
  }
  capabilities: Array<{ value: string; count: number }>
  providers: Array<{ id: string; name: string; count: number }>
  preTagTotal: number
  tags: Array<{ id: string; name: string; count: number }>
  untaggedCount: number
  rows: Array<{
    modelKey: string
    effectiveDisplayName: string
    catalogDefaultName: string
    upstreamModelIds: string[]
    capability: string | null
    provider: { id: string; name: string }
    tags: CanvasModelTag[]
    manualEnabled: boolean
    controlVersion: number
    health: {
      status: CanvasModelHealthStatus
      trigger: 'rate' | 'lastBucket' | null
    }
    summary: CanvasModelMonitoringStats
    trend: Array<CanvasModelMonitoringStats & { from: string; to: string }>
  }>
}

export interface CanvasModelUsageQuery {
  window: 'week' | 'month' | 'custom'
  from?: string
  to?: string
}

/** Real-call results (failed and processing included) and distinct customers; the previous period is [previousFrom, from). */
export interface CanvasModelUsage {
  window: CanvasModelUsageQuery['window']
  from: string
  to: string
  previousFrom: string
  types: Array<{
    capability: string | null
    results: number
    customers: number
    models: number
  }>
  models: Array<{
    modelKey: string
    displayName: string
    catalogDefaultName: string
    upstreamModelIds: string[]
    capability: string | null
    manualEnabled: boolean
    results: number
    customers: number
    previousResults: number
    previousCustomers: number
  }>
}

export interface CanvasModelMonitoringFailures {
  modelKey: string
  from: string
  to: string
  causes: Array<{
    errorCode: string | null
    count: number
    /** false for a customer-caused failure, which no failure rate counts. */
    counted: boolean
    /** Built-in customer message by app language code; null when the code is not an error category. */
    defaultCustomerMessages: Record<string, string> | null
  }>
  pending: {
    queryable: number
    unqueryable: number
    releasedTimeout: number
    releasedByAdmin: number
    lateSuccess: number
  }
  versions: Array<{
    version: number
    effectiveAt: string
    source: string
    upstreamModelIds: string[]
    upstreamChanged: boolean
  }>
}

export interface CanvasModelMonitoringControlResult {
  id: string
  version: number
  status: 'PUBLISHED'
  effectiveAt: string
}

export interface CanvasTaskLogOptions {
  models: Array<{
    modelKey: string
    displayName: string
  }>
  credentialGroups: Array<{ id: string; name: string; providerName: string }>
}

export interface CanvasTaskExecutionSummary {
  expectedResults: number | null
  recordedResults: number
  acceptedResults: number
  processingResults: number
  succeededResults: number
  failedResults: number
  unknownResults: number
  resultsIncomplete: boolean
}

export interface CanvasAdminTaskRecordOutput {
  id: string | null
  outputIndex: number
  quotedPoints: string
  settledPoints: string | null
  executionStatus: string
  billingStatus: string
  /** What administrators read for this result. */
  status: CanvasAdminTaskStatus
  /** Unfinished and not handed to the Provider yet; the customer sees it as queued. */
  queued?: boolean
  error: {
    code?: string | null
    messages?: Record<string, string> | null
    upstreamReason?: string | null
    sanitizedMessage?: string | null
  } | null
  usageSnapshot: Record<string, string | number | boolean | null> | null
  completedAt: string | null
  billingFinalizedAt: string | null
  customerSafeErrorDetail: string | null
  /** Task details only: the provider call this result was last submitted in; null when never submitted. */
  latestSubmissionCallId?: string | null
}

export interface CanvasAdminTaskInputAsset {
  assetId: string
  inputIndex: number
  inputRole: string
  mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO'
  mimeType: string
  sizeBytes: string
  sha256: string
  availableUntil: string | null
  downloadPath: string
}

/** Provider cost completeness of one Task; incomplete calls can be settled by an administrator. */
export interface CanvasAdminTaskProviderCost {
  completeness: 'NOT_REQUIRED' | 'COMPLETE' | 'INCOMPLETE'
  incompleteCalls: Array<{
    callId: string | null
    reason: 'MISSING_USAGE' | 'MISSING_RATE' | 'UNKNOWN_RESULT' | 'UNCLASSIFIED'
    canSettle: boolean
  }>
  manualSettlements: Array<{
    providerCostId: string
    callId: string | null
    status: 'CONFIRMED' | 'VOID'
    amountRmb: string
    settledAt: string
    settledBy: string | null
    reason: string | null
    canRevoke: boolean
  }>
}

/** An administrator's manual result for one UNKNOWN output with frozen points, applied by the Executor that next claims the task. */
export interface CanvasAdminOutputRetrievalAttempt {
  outputIndex: number
  attemptNumber: number
  reasonCode: string
  step: 'DOWNLOAD' | 'VALIDATION' | 'STORAGE'
  outcome: 'RETRY_SCHEDULED' | 'CONFIRMED_FAILED'
  details: {
    httpStatus?: number
    failure?: 'CONNECTION' | 'TIMEOUT'
    /** The host the download failed at, after redirects. */
    host?: string
    /** Why the connection failed, such as ECONNRESET or ENOTFOUND. */
    errorCode?: string
    /** The start of the text the host answered with, credentials replaced. */
    responseBody?: string
  } & Record<string, unknown>
  occurredAt: string
  nextRetryAt: string | null
}

/** What an administrator can deliver of a task now (TASK-RESULT-RECOVER-001). */
export interface CanvasAdminResultRecoveryOptions {
  mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO'
  /** Each result that can be delivered, with the Provider task that covers it. */
  targets: Array<{ outputIndex: number; upstreamTaskId: string | null }>
  /** How a delivery without the Provider's own usage is priced. */
  pricing: 'HELD_POINTS' | 'BILLED_SECONDS' | 'TOKEN_USAGE'
  /** A separation not split into tracks yet takes up to this many files; null for any other task. */
  maxTracks: number | null
  /** Whether the Provider can be asked by an upstream task ID: not for a synchronous channel. */
  queryable: boolean
  heldPoints: string
}

/** The latest request to look up results at the Provider by upstream task ID; it changes no result and no points. */
export interface CanvasAdminTaskRecoveryQuery {
  id: string
  status: 'PENDING' | 'APPLIED' | 'FAILED'
  failureReasonCode: string | null
  createdAt: string
  completedAt: string | null
  items: Array<{
    outputIndex: number
    upstreamTaskId: string
    /** Null when a file was found. */
    failureReasonCode: string | null
    /** The found file while Cloud keeps it, 24 hours or until it is delivered. */
    file: {
      mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO'
      mimeType: string
      sizeBytes: number
      widthPx: number | null
      heightPx: number | null
      durationMs: number | null
    } | null
  }>
}

/** What delivering some results would charge, worked out by Cloud. */
export interface CanvasAdminResultRecoveryCharge {
  /** Null while the seconds the Provider billed are not given. */
  calculatedPoints: string | null
  maxPoints: string
  /** The points are what the results hold because the usage they should be priced by is unknown. */
  usageUnknown: boolean
  releasedOutputIndices: number[]
  releasedPoints: string
}

export interface CanvasAdminTaskResultRecovery {
  id: string
  method: 'LINK' | 'UPSTREAM_ID' | 'UPLOAD'
  status: 'PENDING' | 'APPLIED' | 'FAILED'
  calculatedPoints: string | null
  chargedPoints: string | null
  billedSeconds: string | null
  reason: string | null
  failureReasonCode: string | null
  requestedBy: { principalId: string; displayName: string | null }
  createdAt: string
  completedAt: string | null
  items: Array<{
    outputIndex: number
    resultUrl: string | null
    upstreamTaskId: string | null
    fileName: string | null
    failureReasonCode: string | null
  }>
}

/** An administrator's request to fetch a released result again (OUTPUT-DOWNLOAD-RETRY-001). */
export interface CanvasAdminTaskOutputRefetch {
  id: string
  outputIndex: number
  upstreamTaskId: string | null
  status: 'PENDING' | 'APPLIED' | 'FAILED'
  reason: string | null
  failureReasonCode: string | null
  requestedBy: { principalId: string; displayName: string | null }
  createdAt: string
  completedAt: string | null
}

/** What a Token task's points were worked out from, frozen with its Quote; null for other billing units. */
export interface CanvasAdminTokenBilling {
  tokenRates: Partial<CanvasTokenRateVector>
  timeOfDay: {
    multiplier: string
    timeZone: string
    ruleIndex: number | null
  } | null
  inputTokensEstimate: string | null
  maxTokens: number | null
  requestedMaxTokens: number | null
  /** Image and video tasks: the estimated Tokens of every category for all results, which the hold was worked out from. */
  resultEstimate: {
    tokens: Partial<Record<CanvasTokenCategory, string>>
    results: number
    resultKind: 'IMAGE' | 'VIDEO'
  } | null
}

export interface CanvasTaskPlatformIssue {
  occurredAt: string
  retryAt: string
  /** Null for a task priced without a billing snapshot, which has no execution deadline. */
  releaseAt: string | null
  errorName: string | null
  errorCode: string | null
  location: string | null
}

export interface CanvasAdminTaskRecordDetail {
  id: string
  customerId: string
  customerName: string | null
  customerModelId: string
  displayNameSnapshot: string
  quotedPoints: string
  settledPoints: string | null
  deductedPoints: string | null
  releasedPoints: string | null
  outstandingDebtPoints: string | null
  derivedExecutionStatus: CanvasAdminTaskStatus
  executionSummary: CanvasTaskExecutionSummary
  settlementProgress: string
  executionStatus: string
  customerBillingStatus: string
  billingUnit: string | null
  billingFinalizedAt: string | null
  unknownDeadlineAt: string | null
  /** The platform error the task waits after, with the error name, code and code location the Executor recorded. */
  platformIssue: CanvasTaskPlatformIssue | null
  earlyReleaseAllowed: boolean
  earlyReleaseBlockedReason:
    | 'TASK_NOT_ELIGIBLE'
    | 'RESULT_RECOVERY_PENDING'
    | null
  /** Null when no result can be delivered, or while a recovery waits for the executor. */
  resultRecovery: CanvasAdminResultRecoveryOptions | null
  resultRecoveryQuery: CanvasAdminTaskRecoveryQuery | null
  resultRecoveries: CanvasAdminTaskResultRecovery[]
  /** Results whose retrieval failed and whose points were released, which an administrator may fetch again. */
  refetchTargets: Array<{
    outputIndex: number
    upstreamTaskId: string | null
  }>
  outputRefetches: CanvasAdminTaskOutputRefetch[]
  providerCost?: CanvasAdminTaskProviderCost
  parameters: Record<string, string | number | boolean | null> | null
  /** How several results are produced; null for a text task, which has one answer. */
  multiResultMode: 'NATIVE' | 'FANOUT' | null
  /** The Quote priced the whole request once (a fixed-count model): the first result carries the points, the others 0. */
  requestBatchPricing: boolean
  tokenBilling: CanvasAdminTokenBilling | null
  failureLocation:
    | 'EXECUTOR_PREFLIGHT'
    | 'PROVIDER_NETWORK'
    | 'PROVIDER_RESPONSE'
    | 'OUTPUT_DOWNLOAD'
    | 'RESPONSE_PROCESSING'
    | 'STORAGE'
    | null
  preflightDiagnostic: {
    stage: string
    reason: string
    field?: string
    rule?: string
    detail?: string
  } | null
  outputs: CanvasAdminTaskRecordOutput[]
  /** Every failed attempt to download, check or store a result after the Provider returned it (at most 5 per result). */
  outputRetrievalAttempts: CanvasAdminOutputRetrievalAttempt[]
  upstreamTasks: CanvasAdminTaskUpstreamTask[]
  inputAssets: CanvasAdminTaskInputAsset[]
  upstreamTaskId: string | null
  taskError: {
    code?: string | null
    messages?: Record<string, string> | null
    upstreamReason?: string | null
  } | null
  acceptedAt: string
  completedAt: string | null
}

export interface CanvasAdminTaskPointRecord {
  id: string
  occurredAt: string
  eventType: string
  outputIndex: number | null
  points: string
  lotType: string | null
  sourceLotType: string | null
  targetLotType: string | null
  ledgerId: string | null
  sourceLedgerId: string | null
  targetLedgerId: string | null
  pointLotId: string | null
  sourceLotId: string | null
  targetLotId: string | null
  allocationId: string | null
  debtId: string | null
  remainingBefore: string | null
  remainingAfter: string | null
  reservedBefore: string | null
  reservedAfter: string | null
  sourceRemainingBefore: string | null
  sourceRemainingAfter: string | null
  sourceReservedBefore: string | null
  sourceReservedAfter: string | null
  targetRemainingBefore: string | null
  targetRemainingAfter: string | null
  targetReservedBefore: string | null
  targetReservedAfter: string | null
}

export interface CanvasAdminPointLot {
  id: string
  type: string
  sourceType: string
  rechargeOrderId: string | null
  rechargeOrderNumber: string | null
  initialPoints: string
  remainingPoints: string
  reservedPoints: string
  availablePoints: string
  expiresAt: string | null
  issuedAt: string
}

export interface CanvasCustomerPriceAssignment {
  id: string
  priceGroupId: string
  internalName: string
  version: number
  reason: string
  actorName: string | null
  effectiveAt: string
  endedAt: string | null
}

export interface CanvasCustomerPriceAssignments extends CanvasPage<CanvasCustomerPriceAssignment> {
  customerId: string
  customerName: string | null
  currentGroup: Pick<
    CanvasPriceGroupVersion,
    'id' | 'internalName' | 'version' | 'status'
  >
}

export type CanvasBusinessFactKind =
  | 'task'
  | 'output'
  | 'debt'
  | 'repayment'
  | 'quote'
  | 'lot'
  | 'ledger'
  | 'allocation'
  | 'order'
  | 'payment'
  | 'pointReturn'
  | 'refund'
  | 'recovery'
  | 'cost'
  | 'reconciliation'
export interface CanvasBusinessFact {
  id: string
  kind: CanvasBusinessFactKind
  name: string
  status: string
  at: string
}
export interface CanvasBusinessFactDetail extends CanvasBusinessFact {
  fields: Record<
    string,
    | string
    | null
    | Array<{
        pointLotId: string
        pointLedgerId: string
        points: string
        expiresAt: string | null
      }>
  >
}
export interface CanvasBusinessFactPage extends CanvasPage<CanvasBusinessFact> {
  fact?: CanvasBusinessFactDetail
}

// SUPPORT-CHAT-001: 客户管理 › 客服会话 and 客服设置.
export type CanvasSupportMessageKind =
  | 'TEXT'
  | 'IMAGE'
  | 'LOG'
  | 'SYSTEM_NOTICE'

export interface CanvasSupportAttachment {
  id: string
  kind: 'IMAGE' | 'LOG'
  mimeType: string
  sizeBytes: number
  /** A 10-minute storage address, or a Cloud path read with credentials in the local Mock store. */
  url: string | null
  /** The same file saved instead of shown (Content-Disposition attachment); null with url. */
  downloadUrl: string | null
  urlExpiresAt: string | null
}

export interface CanvasAdminSupportMessage {
  seq: number
  sender: 'CUSTOMER' | 'ADMIN' | 'SYSTEM'
  adminName: string | null
  kind: CanvasSupportMessageKind
  text: string | null
  attachment: CanvasSupportAttachment | null
  createdAt: string
}

export interface CanvasAdminSupportMessages {
  messages: CanvasAdminSupportMessage[]
  hasEarlier: boolean
}

export interface CanvasAdminSupportConversation {
  id: string
  customer: { id: string; userId: string; name: string | null }
  pending: boolean
  pendingSince: string | null
  lastMessage: CanvasAdminSupportMessage | null
}

export interface CanvasAdminSupportConversationQuery {
  filter: 'all' | 'pending'
  /** Only this conversation, for a link to one that is not on the current page. */
  id?: string
  q?: string
  page: number
  pageSize: number
}

/** Where Cloud lets the browser upload one declared file. */
export type CanvasIssuedUpload =
  | {
      method: 'PUT'
      url: string
      headers: Record<string, string>
      expiresAt: string
    }
  | {
      method: 'POST'
      url: string
      fields: Record<string, string>
      fileField: string
      expiresAt: string
    }

export interface CanvasSupportAttachmentIssued {
  attachmentId: string
  upload: CanvasIssuedUpload
}

export type CanvasSupportRetentionDays = 3 | 7 | 15 | 30
/**
 * A customer message while the conversation already waits alerts again once the last alert is `followUpMinutes` old; a
 * wait unanswered after `reminderMinutes` is reminded once.
 */
export interface CanvasSupportMessageAlertSettings {
  followUpMinutes: number
  reminderMinutes: number
}
/** A customer whose tasks on one model fail `threshold` times within `windowHours` alerts the internal group. */
export interface CanvasSupportFailureAlertSettings {
  threshold: number
  windowHours: number
}

/** Plain texts inserted into a reply (conversation) or a failure notice. */
export interface CanvasSupportQuickReplies {
  conversation: string[]
  failureNotice: string[]
}

/**
 * The same hours every day in Beijing time, HH:mm; `end` is after `start` and at most 24:00, so a range never crosses
 * midnight. The client chat shows them under its title.
 */
export interface CanvasSupportWorkingHours {
  start: string
  end: string
}

export interface CanvasSupportSettings {
  retentionDays: CanvasSupportRetentionDays
  messageAlerts: CanvasSupportMessageAlertSettings
  failureAlerts: CanvasSupportFailureAlertSettings
  quickReplies: CanvasSupportQuickReplies
  workingHours: CanvasSupportWorkingHours
  version: number | null
  effectiveAt: string | null
}

export interface CanvasSupportSettingsInput {
  retentionDays: CanvasSupportRetentionDays
  messageAlerts: CanvasSupportMessageAlertSettings
  failureAlerts: CanvasSupportFailureAlertSettings
  quickReplies: CanvasSupportQuickReplies
  workingHours: CanvasSupportWorkingHours
}

// NOTIFICATIONS-001: 运行管理 › 通知, where operations notices go.
export type CanvasNotificationAddressType =
  | 'WECOM'
  | 'DINGTALK'
  | 'FEISHU'
  | 'SLACK'
  | 'JSON'
  | 'EMAIL'

/** A saved address; hint is a Webhook's host and last four characters, or the masked email. */
export interface CanvasNotificationAddress {
  id: string
  name: string
  type: CanvasNotificationAddressType
  hint: string
}

export interface CanvasNotificationEvent {
  category: string
  enabled: boolean
  addressIds: string[]
}

export interface CanvasNotificationDelivery {
  at: string
  ok: boolean
  reason: string | null
}

export interface CanvasNotificationSettings {
  /** 0 before the first save; sent back as expectedVersion. */
  version: number
  addresses: CanvasNotificationAddress[]
  /** Every event Cloud can notify, keyed by event ID. */
  events: Record<string, CanvasNotificationEvent>
  addressTypes: CanvasNotificationAddressType[]
  lastDeliveries: Record<string, CanvasNotificationDelivery>
}

export interface CanvasNotificationSettingsInput {
  expectedVersion: number
  /** Every address to keep; a new one brings its own id. url / email only when new or changed. */
  addresses: Array<{
    id: string
    name: string
    type: CanvasNotificationAddressType
    url?: string
    email?: string
  }>
  events: Record<string, { enabled: boolean; addressIds: string[] }>
}

export interface CanvasNotificationTest {
  ok: boolean
  reason: string | null
}

export interface CanvasSupportFailureAlertCustomer {
  alertId: string
  customer: { id: string; userId: string; name: string | null }
  failureCount: number
  firstFailedAt: string
  lastFailedAt: string
  /** When the customer was last told the failure is still being worked on. */
  lastNotifiedAt: string | null
}

export interface CanvasSupportFailureAlertModel {
  modelKey: string
  modelName: string
  customers: CanvasSupportFailureAlertCustomer[]
}

export interface CanvasSupportFailureAlerts {
  threshold: number
  windowHours: number
  models: CanvasSupportFailureAlertModel[]
}

/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.
*/

export type ExecutionPolicyKind =
  | 'GLOBAL_LIMITS'
  | 'CHANNEL_POLICY'
  | 'ERROR_MAPPING'
  | 'LIMIT_RULES'
  | 'CREDENTIAL_GROUP_POLICY'
  | 'CREDENTIAL_GROUP_LIMITS'

export type PublishableExecutionPolicyKind =
  | 'GLOBAL_LIMITS'
  | 'ERROR_MAPPING'
  | 'CREDENTIAL_GROUP_POLICY'
  | 'CREDENTIAL_GROUP_LIMITS'

export type ExecutionLocale = 'zhCN' | 'en' | 'fr' | 'ru' | 'ja' | 'vi' | 'zhTW'

export interface GlobalExecutionConfig {
  instanceConcurrency: number
  queryReservedConcurrency: number
  userOutputLimit: number
  defaultPollIntervalMs: number
  /** The download retry status codes of an API Key group that sets none. */
  defaultDownloadRetryStatusCodes: number[]
}

export interface ChannelExecutionConfig {
  /** One request to an asynchronous upstream (submission, query) or one result download. */
  requestTimeoutMs: number
  /** A synchronous upstream's request, held for the whole generation, and its result downloads. */
  syncRequestTimeoutMs: number
  streamIdleTimeoutMs: number
  pollIntervalMs: number
  deadlineMs: number
  /** The deadline of a task whose returned result waits for a retrieval retry. A group that sets none uses 12 hours, or deadlineMs when longer. */
  outputRetrievalDeadlineMs?: number
  unknownReleaseMs: number
  /** The upstream's processing time kept before the deadline: no submission starts later than deadline − this. */
  submitReserveMs: number
  requestConcurrency: number
  asyncInFlightLimit: number
  /** HTTP statuses of a result download tried again until the result retrieval deadline instead of counting against five attempts. */
  downloadRetryStatusCodes: number[]
}

/** Mirrors Cloud `ERROR_CATEGORIES`, in its order. */
export const errorCategories = [
  'INVALID_REQUEST',
  'CUSTOMER_CAUSED',
  'CONTENT_REJECTED',
  'PROVIDER_AUTH_FAILED',
  'PROVIDER_BALANCE_INSUFFICIENT',
  'PROVIDER_ACCESS_DENIED',
  'PROVIDER_ENDPOINT_NOT_FOUND',
  'PROVIDER_MODEL_UNAVAILABLE',
  'PROVIDER_REQUEST_TIMEOUT',
  'PROVIDER_RATE_LIMITED',
  'PROVIDER_INTERNAL_ERROR',
  'PROVIDER_BAD_GATEWAY',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_GATEWAY_TIMEOUT',
  'PROVIDER_UNKNOWN_ERROR',
] as const
export type ErrorCategory = (typeof errorCategories)[number]

export type ErrorRuleType = 'HTTP_STATUS' | 'JSON'
export type ErrorConditionOperator = 'EQUALS' | 'CONTAINS'
export type ErrorConditionValueType = 'STRING' | 'NUMBER' | 'BOOLEAN' | 'NULL'
export type ExecutionDisposition = 'CONFIRMED_FAILED' | 'UNKNOWN'

export interface ErrorJsonCondition {
  path: string
  operator: ErrorConditionOperator
  valueType: ErrorConditionValueType
  value: string | number | boolean | null
}

export interface ErrorRule {
  id: string
  version: number
  enabled: boolean
  ruleType: ErrorRuleType
  httpStatus: number | null
  conditions: ErrorJsonCondition[]
  category: ErrorCategory
  clientMessages: Partial<Record<ExecutionLocale, string>>
  adminNote: string
  executionDisposition?: ExecutionDisposition
  hideUpstreamReason?: boolean
  source: 'SYSTEM' | 'OVERRIDE' | 'CUSTOM'
}

export interface TokenIncludes {
  input: boolean
  output: boolean
  cacheRead: boolean
  cacheWrite: boolean
}

export interface LimitRule {
  id: string
  enabled: boolean
  scope:
    | 'CHANNEL'
    | 'CREDENTIAL_GROUP'
    | 'CREDENTIAL'
    | 'MODEL'
    | 'MODEL_GROUP'
    | 'CREDENTIAL_MODEL'
  credentialGroupId?: string
  modelKeys?: string[]
  sharedGroup?: string
  metric: 'CONCURRENCY' | 'RPM' | 'TPM' | 'ASYNC_IN_FLIGHT'
  limit: string
  tokenIncludes?: TokenIncludes
}

export interface PolicyResolution<TConfigured, TEffective> {
  kind: ExecutionPolicyKind
  scopeKey: string
  version: number | null
  configured: TConfigured
  effective: TEffective
  inherited: string[]
}

export type GlobalPolicy = PolicyResolution<
  Partial<GlobalExecutionConfig>,
  GlobalExecutionConfig
>
export type ChannelPolicy = PolicyResolution<
  Partial<ChannelExecutionConfig>,
  ChannelExecutionConfig
> & {
  /** Cloud's value of each field for a group that sets none. */
  defaults: Required<ChannelExecutionConfig>
}
export type ErrorPolicy = PolicyResolution<
  { rules?: ErrorRule[]; showSafeErrorDetailsToCustomer?: boolean },
  { rules: ErrorRule[]; showSafeErrorDetailsToCustomer: boolean }
>
export type LimitPolicy = PolicyResolution<
  { rules?: LimitRule[] },
  { rules: LimitRule[] }
>

export interface ExecutionInstance {
  queueName: string
  mode: string
  workerId: string
  status: string
  credentialsConfigured: boolean
  startedAt: string | null
  heartbeatAt: string | null
  leaseExpiresAt: string | null
  stoppedAt: string | null
  updatedAt: string | null
  waitingArea: { count: number; limit: number | null; nearlyFull: boolean }
  databaseCommunication: {
    status: 'NORMAL' | 'RECENT_FAILURES'
    failureStreak: number
    lastFailedAt: string | null
  }
}

export type ExecutionAttentionType =
  | 'OUTPUT_TOO_LARGE'
  | 'RETRY_EXHAUSTED'
  | 'UNRECOGNIZED_PROVIDER_STATUS'
  | 'PLATFORM_ERROR_RETRY'
  | 'WAITING_AREA_NEARLY_FULL'
  | 'DATABASE_UNSTABLE'

export interface ExecutionAttention {
  type: ExecutionAttentionType
  count: number
  latestAt: string | null
  taskLogFilters?: {
    failureReason?: 'PROVIDER_OUTPUT_TOO_LARGE' | 'RETRY_EXHAUSTED'
    unrecognizedStatus?: 'present'
    platformIssue?: 'present'
    /** The 24-hour window; absent for PLATFORM_ERROR_RETRY, which counts every task waiting now. */
    from?: string
  }
  /** UNRECOGNIZED_PROVIDER_STATUS only: each provider channel and status value, most recent first. */
  unrecognizedStatuses?: Array<{
    providerName: string
    channelCode: string
    status: string
    taskCount: number
    latestAt: string
  }>
}

export interface ExecutionOverview {
  global: GlobalPolicy
  credentialGroups: Array<{
    id: string
    name: string
    providerId: string
    providerName: string | null
  }>
  instances: ExecutionInstance[]
  attention: ExecutionAttention[]
  systemRecovery: {
    heartbeatMs: number
    leaseMs: number
    scanMs: number
    defaultInstances: number
  }
}

export type ExecutionCapacityStatus =
  | 'AVAILABLE'
  | 'REQUEST_CONCURRENCY_FULL'
  | 'INSTANCE_CONCURRENCY_FULL'
  | 'GROUP_REQUEST_CONCURRENCY_FULL'
  | 'ASYNC_IN_FLIGHT_FULL'
  | 'QUERY_CAPACITY_RESERVED'
  | 'REQUEST_RATE_LIMITED'
  | 'TOKEN_RATE_LIMITED'
  | 'DATA_INVARIANT'
  | 'MULTIPLE_LIMITS'
  | 'EXECUTOR_UNAVAILABLE'

export type ExecutionCapacityReason = Exclude<
  ExecutionCapacityStatus,
  'AVAILABLE' | 'REQUEST_CONCURRENCY_FULL' | 'MULTIPLE_LIMITS'
>

export interface ExecutionCapacityCounter {
  used: number
  limit: number
}

export interface ExecutionCapacityItem {
  credentialGroupId: string
  providerName: string
  credentialGroupName: string
  requestConcurrency: ExecutionCapacityCounter
  asyncInFlight: ExecutionCapacityCounter
  waitingTasks: number
  unqueryableUnconfirmedTasks: number
  status: ExecutionCapacityStatus
  reasons: ExecutionCapacityReason[]
}

export interface ExecutionCapacityOverview {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  total: number
  providers: Array<{ id: string; name: string }>
  /** Tasks with a result waiting for confirmation that can or cannot be queried at the provider. */
  unconfirmed: { queryableTasks: number; unqueryableTasks: number }
  items: ExecutionCapacityItem[]
}

export type ExecutionCapacityFilterStatus =
  | 'AVAILABLE'
  | Exclude<
      ExecutionCapacityStatus,
      'REQUEST_CONCURRENCY_FULL' | 'MULTIPLE_LIMITS'
    >

export type ExecutionWaitStage = 'SUBMIT' | 'QUERY'
export type ExecutionWaitRequestState =
  | 'NOT_SENT'
  | 'MAY_HAVE_BEEN_SENT'
  | 'ACCEPTED_BY_PROVIDER'

export interface ExecutionWaitItem {
  taskId: string
  displayNameSnapshot: string
  effectiveDisplayName: string
  catalogDefaultName: string
  modelKey: string
  upstreamModelId: string | null
  waitingOutputs: number
  totalOutputs: number
  credentialGroupId: string
  stage: ExecutionWaitStage
  blockingStatus: ExecutionCapacityStatus
  observedValue: string
  limitValue: string
  requestState: ExecutionWaitRequestState
  startedAt: string
  nextAttemptAt: string
  updatedAt: string
}

export type ExecutionResultPositionState =
  | 'WAITING'
  | 'RUNNING'
  | 'SUCCEEDED'
  | 'FAILED'

export interface ExecutionWaitDetail extends ExecutionWaitItem {
  positions: Array<{
    outputIndex: number
    state: ExecutionResultPositionState
  }>
}

export interface ExecutionWaitPage {
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
  total: number
  items: ExecutionWaitItem[]
}

export interface CredentialGroupExecutionOverview {
  global: GlobalPolicy
  credentialGroupId: string
  providerId: string
  group: ChannelPolicy
  errors: ErrorPolicy
  limits: LimitPolicy
  models: Array<{
    id: string
    modelKey: string
    effectiveDisplayName: string
    catalogDefaultName: string
    providerChannelId: string
    /** The poll interval the model's current channel Profile fixes, or null when the group's interval applies. */
    channelPollIntervalMs: number | null
    upstreamModelIds: string[]
  }>
}

/** A recognized relay-gateway error on a submission (Cloud `GatewayError`); administrator-only. */
export interface GatewayError {
  gateway: 'NEW_API'
  kind: 'OWN' | 'FORWARDED'
  code: string | null
  groupId: string | null
}

export interface ErrorPreviewResult {
  facts: {
    httpStatus?: number
    upstreamCode?: string
    message?: string
  }
  upstreamRequestId: string | null
  upstreamRequestIdSource: string | null
  upstreamTaskId: string | null
  upstreamTaskIdSource: string | null
  canvasErrorCode: string | null
  upstreamErrorCode: string | null
  errorCategory: ErrorCategory
  sanitizedResponse: unknown
  adminNote: string | null
  customerSafeErrorDetail:
    | 'UPSTREAM_ERROR_CODE_PRESENT'
    | 'UPSTREAM_ERROR_MESSAGE_PRESENT'
    | 'UPSTREAM_ERROR_BODY_UNREADABLE'
    | 'UPSTREAM_ERROR_FIELDS_UNRECOGNIZED'
    | 'UPSTREAM_ERROR_DETAIL_UNRECOGNIZED'
  match: {
    ruleId: string
    ruleVersion: number
    category: ErrorCategory
    clientMessage: string
    messageSource: 'CUSTOM' | 'SYSTEM_DEFAULT'
    clientHttpStatus: number
    executionDisposition: ExecutionDisposition
    executionDispositionSource: 'RULE' | 'SYSTEM'
    hideUpstreamReason?: boolean
  }
  gatewayError?: GatewayError
  customerView: {
    message: string
    upstreamReason: string | null
  }
}

export type PublishedExecutionPolicy =
  | GlobalPolicy
  | ChannelPolicy
  | ErrorPolicy
  | LimitPolicy

export interface ExecutorDrainState {
  queueName: string
  draining: boolean
  drainId: string | null
  startedAt: string | null
  expiresAt: string | null
  startedByPrincipalId: string | null
  inFlight: {
    harmedByRestart: number
    continuingAfterRestart: number
  }
  serverTime: string
}

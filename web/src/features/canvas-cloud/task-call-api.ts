/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.
*/

import { api } from '@/lib/api'

import type { GatewayError } from './execution-types'

export interface CanvasTaskCall {
  localCallId: string
  outputIndices: number[]
  callType: string
  attemptCount: number
  /** This submission is the Nth automatic retry of a refused one (Profile submitRetry), or null. */
  retryNumber: number | null
  /** An automatic retry followed this refused submission. */
  retried: boolean
  chainState: string
  providerName: string | null
  channelCode: string | null
  channelVersion: number | null
  upstreamModelId: string | null
  credentialGroupName: string | null
  credentialGroupVersion: number | null
  workerId: string | null
  upstreamRequestId: string | null
  upstreamTaskId: string | null
  initialHttpStatus: number | null
  finalHttpStatus: number | null
  durationMs: number | null
  canvasErrorCode: string | null
  upstreamErrorCode: string | null
  errorCategory: string | null
  sanitizedError: string | null
  matchedRule: {
    ruleType: 'HTTP_STATUS' | 'JSON'
    httpStatus: number | null
    conditions: Array<{
      path: string
      operator: 'EQUALS' | 'CONTAINS'
      valueType: 'STRING' | 'NUMBER' | 'BOOLEAN' | 'NULL'
      value: string | number | boolean | null
    }>
    adminNote: string
  } | null
  executionJudgement: {
    status: 'SUCCEEDED' | 'CONFIRMED_FAILED' | 'UNKNOWN'
    source: 'RULE' | 'SYSTEM' | 'PROVIDER_STATE'
    providerStatus?: string
  } | null
  sanitizedResponse: unknown
  responseBodyRecorded: boolean
  responseFromQuery: boolean
  providerResponseDiagnostic: CanvasProviderResponseDiagnostic | null
  /** The latest provider status in this call chain that the interface template lists in no state group. */
  unrecognizedStatus: string | null
  gatewayError?: GatewayError
  errorRuleId: string | null
  errorRuleVersion: number | null
  sanitizedRequest: unknown
  startedAt: string | null
  sentAt: string | null
  finalRespondedAt: string | null
}

export interface CanvasProviderResponseDiagnostic {
  contentType: string
  schema?: {
    field?: string
    rule?: string
    detail: string
  }
  summary: {
    kind: 'object' | 'array' | 'scalar' | 'null'
    byteLength: number
    declaredByteLength?: number
    fields?: string[]
    itemCount?: number
  }
}

export interface CanvasTaskCallPage {
  page: number
  pageSize: number
  total: number
  items: CanvasTaskCall[]
}

export interface CanvasTaskCallQuery {
  upstreamTaskId?: string
  page: number
  pageSize: 10 | 20 | 30 | 40 | 50 | 100
}

export async function getCanvasTaskCalls(
  taskId: string,
  query: CanvasTaskCallQuery,
  signal?: AbortSignal
): Promise<CanvasTaskCallPage> {
  return (
    await api.get<CanvasTaskCallPage>(
      `/canvas-api/v1/web/admin/tasks/${encodeURIComponent(taskId)}/calls`,
      { params: query, signal, skipErrorHandler: true }
    )
  ).data
}

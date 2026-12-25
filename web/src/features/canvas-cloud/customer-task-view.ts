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
import { normalizeInterfaceLanguage } from '@/i18n/languages'

import type {
  CanvasAdminTaskRecordDetail,
  CanvasAdminTaskRecordOutput,
} from './types'

/**
 * Reproduces what Canvas Web shows the customer for a Cloud task
 * (`cloudTaskNodeStatus()`, the result picker and the task information dialog)
 * from the administrator task detail. Keep the rules aligned with
 * `canvas-web/src/utils/cloudTaskFlow.ts`, `taskErrorDetails.ts` and `cloudNodeText.ts`.
 */

export const ADMIN_CONFIRMED_UPSTREAM_FAILURE_CODE =
  'ADMIN_CONFIRMED_UPSTREAM_FAILED'

export const CUSTOMER_FALLBACK_ERROR_KEY = 'Customer task view fallback error'

type CustomerTask = Pick<
  CanvasAdminTaskRecordDetail,
  | 'executionStatus'
  | 'derivedExecutionStatus'
  | 'customerBillingStatus'
  | 'unknownDeadlineAt'
  | 'platformIssue'
  | 'releasedPoints'
  | 'billingFinalizedAt'
  | 'taskError'
> & {
  outputs: Array<
    Pick<
      CanvasAdminTaskRecordOutput,
      'outputIndex' | 'executionStatus' | 'billingStatus' | 'error' | 'queued'
    >
  >
}

const isReleased = (status: string) =>
  status === 'RELEASED_FAILED' || status === 'RELEASED_TIMEOUT'

export type CustomerNodeStatus = {
  key: string
  failed: boolean
  /** The amber state of a task waiting after a platform error. */
  attention?: true
}

export function customerNodeStatus(
  task: CustomerTask,
  now = Date.now()
): CustomerNodeStatus {
  const { outputs } = task
  const multiple = outputs.length > 1
  const hasSucceeded = outputs.some(
    (output) => output.executionStatus === 'SUCCEEDED'
  )
  const partial =
    task.derivedExecutionStatus === 'PARTIAL_SUCCESS' ||
    (multiple &&
      hasSucceeded &&
      outputs.some((output) => output.executionStatus === 'CONFIRMED_FAILED'))
  const releasedPartial =
    multiple &&
    hasSucceeded &&
    outputs.some((output) => output.executionStatus !== 'SUCCEEDED') &&
    outputs.every((output) => output.billingStatus !== 'FROZEN')
  if (
    (partial && task.customerBillingStatus === 'SETTLED') ||
    releasedPartial
  ) {
    return { key: 'Customer task view partially completed', failed: false }
  }
  if (
    task.executionStatus === 'SUCCEEDED' &&
    task.customerBillingStatus === 'SETTLED'
  ) {
    return { key: 'Customer task view completed', failed: false }
  }
  if (
    task.executionStatus === 'CONFIRMED_FAILED' ||
    task.customerBillingStatus === 'RELEASED_FAILED'
  ) {
    return {
      key:
        task.customerBillingStatus === 'RELEASED_FAILED'
          ? 'Customer task view failed points released'
          : 'Customer task view failed',
      failed: true,
    }
  }
  if (task.customerBillingStatus === 'RELEASED_TIMEOUT') {
    return { key: 'Customer task view failed points released', failed: true }
  }
  if (task.executionStatus === 'UNKNOWN') {
    const countdown =
      task.customerBillingStatus === 'FROZEN'
        ? customerReleaseCountdown(task.unknownDeadlineAt, now)
        : null
    return {
      key: countdown?.expired
        ? 'Customer task view releasing points'
        : 'Customer task view verifying',
      failed: false,
    }
  }
  // A running task waiting after a platform error shows it with its retry time (FreeCanvasNode `platformIssueOverlay`).
  if (task.platformIssue) {
    return {
      key: 'Customer task view platform issue',
      failed: false,
      attention: true,
    }
  }
  // Every result still to come waits for its turn at the Provider.
  const unfinished = outputs.filter(
    (output) =>
      output.executionStatus !== 'SUCCEEDED' &&
      output.executionStatus !== 'CONFIRMED_FAILED'
  )
  if (
    unfinished.length > 0 &&
    unfinished.every((output) => output.queued === true)
  ) {
    return { key: 'Customer task view queued', failed: false }
  }
  return { key: 'Customer task view running', failed: false }
}

/**
 * Result picker label, as `cloudOutputPhase()`: an unfinished position reads like a single-result
 * node: not handed to the Provider yet is queued, UNKNOWN is being confirmed, anything else is
 * still generating. Canvas Web only shows the picker for multiple results.
 */
export function customerOutputLabelKey(
  output: Pick<
    CanvasAdminTaskRecordOutput,
    'executionStatus' | 'billingStatus' | 'queued'
  >
): string {
  if (output.executionStatus === 'SUCCEEDED') {
    return 'Customer task view succeeded'
  }
  if (output.executionStatus === 'CONFIRMED_FAILED') {
    return 'Customer task view confirmed failed'
  }
  if (isReleased(output.billingStatus)) return 'Customer task view released'
  if (output.queued === true) return 'Customer task view queued'
  if (output.executionStatus === 'UNKNOWN') {
    return 'Customer task view confirming'
  }
  return 'Customer task view generating'
}

/** Translation key and values of the time left before frozen points are released. */
export type CustomerReleaseCountdown =
  | { expired: true; key: string; values: Record<string, never> }
  | {
      expired: false
      key: string
      values: { hours?: number; minutes?: number }
    }

/**
 * As Canvas Web `cloudReleaseCountdown()`: the time left rounded to the minute, with under one
 * minute stated as such; null without a valid deadline.
 */
export function customerReleaseCountdown(
  deadlineAt: string | null | undefined,
  now = Date.now()
): CustomerReleaseCountdown | null {
  const deadline = deadlineAt ? Date.parse(deadlineAt) : Number.NaN
  if (!Number.isFinite(deadline)) return null
  const remaining = deadline - now
  if (remaining <= 0) {
    return {
      expired: true,
      key: 'Customer task view deadline expired',
      values: {},
    }
  }
  if (remaining < 60_000) {
    return {
      expired: false,
      key: 'Customer task view release under one minute',
      values: {},
    }
  }
  const totalMinutes = Math.round(remaining / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) {
    return {
      expired: false,
      key: 'Customer task view release minutes',
      values: { minutes },
    }
  }
  if (minutes === 0) {
    return {
      expired: false,
      key: 'Customer task view release hours',
      values: { hours },
    }
  }
  return {
    expired: false,
    key: 'Customer task view release hours minutes',
    values: { hours, minutes },
  }
}

export type CustomerDeadline =
  | { kind: 'hidden' }
  | { kind: 'missing' }
  | { kind: 'scheduled'; at: string; countdown: CustomerReleaseCountdown }

export function customerDeadline(
  task: CustomerTask,
  now = Date.now()
): CustomerDeadline {
  // As `cloudTaskDeadlineInfo()`: an UNKNOWN task's frozen deadline, or the execution deadline of a task waiting after a
  // platform error.
  if (task.customerBillingStatus !== 'FROZEN') return { kind: 'hidden' }
  if (task.executionStatus !== 'UNKNOWN' && !task.platformIssue?.releaseAt) {
    return { kind: 'hidden' }
  }
  const at =
    task.executionStatus === 'UNKNOWN'
      ? task.unknownDeadlineAt
      : (task.platformIssue?.releaseAt ?? null)
  const countdown = customerReleaseCountdown(at, now)
  if (!countdown || !at) return { kind: 'missing' }
  return { kind: 'scheduled', at, countdown }
}

export type CustomerPoints = {
  key: string
  points?: string
  finalizedAt: string | null
}

export function customerPoints(task: CustomerTask): CustomerPoints {
  if (task.customerBillingStatus === 'FROZEN') {
    return { key: 'Customer task view points frozen', finalizedAt: null }
  }
  const released =
    task.releasedPoints && /^[1-9]\d*$/.test(task.releasedPoints)
      ? task.releasedPoints
      : undefined
  const finalizedAt = task.billingFinalizedAt
  if (task.customerBillingStatus === 'SETTLED') {
    return released
      ? {
          key: 'Customer task view points settled and released',
          points: released,
          finalizedAt,
        }
      : { key: 'Customer task view points settled', finalizedAt }
  }
  return released
    ? {
        key: 'Customer task view points released amount',
        points: released,
        finalizedAt,
      }
    : { key: 'Customer task view points released', finalizedAt }
}

export type CustomerErrorMessage =
  | { kind: 'key'; key: string }
  | { kind: 'text'; text: string }

type CustomerTaskError = NonNullable<CustomerTask['taskError']>

/**
 * As `cloudTaskFailureDetails()`: the errors of the confirmed failed results come first; the
 * task-level error is read only when no result has one. (Cloud fills the administrator task error
 * from the failure code alone, which carries no customer message.)
 */
function customerFailureErrors(task: CustomerTask): CustomerTaskError[] {
  const fromOutputs = task.outputs
    .filter((output) => output.executionStatus === 'CONFIRMED_FAILED')
    .map((output) => output.error)
    .filter((error): error is CustomerTaskError => Boolean(error))
  if (fromOutputs.length) return fromOutputs
  return task.taskError ? [task.taskError] : []
}

/** A value shown for several failed results only when they all agree. */
function agreed(values: Array<string | undefined>): string | undefined {
  return values.length && values.every((value) => value === values[0])
    ? values[0]
    : undefined
}

/**
 * The administrator confirmation message, else the frozen localized customer message (a
 * mapping's text or the category default) when every failed result agrees, else the client
 * fallback. Upstream text only appears as the separate reason.
 */
function errorMessageOf(
  errors: CustomerTaskError[],
  language: string
): CustomerErrorMessage {
  const locale = normalizeInterfaceLanguage(language)
  if (
    errors.some((error) => error.code === ADMIN_CONFIRMED_UPSTREAM_FAILURE_CODE)
  ) {
    return { kind: 'key', key: ADMIN_CONFIRMED_UPSTREAM_FAILURE_CODE }
  }
  const localized = agreed(
    errors.map((error) => error.messages?.[locale]?.trim() || undefined)
  )
  return localized
    ? { kind: 'text', text: localized }
    : { kind: 'key', key: CUSTOMER_FALLBACK_ERROR_KEY }
}

export function customerErrorMessage(
  task: CustomerTask,
  language: string
): CustomerErrorMessage {
  return errorMessageOf(customerFailureErrors(task), language)
}

/** Cloud's own message for one failed result, for places that show the provider's reason under its own label. */
export function resultErrorMessage(
  error: CustomerTaskError | null,
  language: string
): CustomerErrorMessage {
  return errorMessageOf(error ? [error] : [], language)
}

function upstreamReasonOf(errors: CustomerTaskError[]): string | null {
  return (
    agreed(errors.map((error) => error.upstreamReason?.trim() || undefined)) ??
    null
  )
}

/** The upstream reason Cloud attached for customers, kept only when every failed result agrees. */
export function customerUpstreamReason(task: CustomerTask): string | null {
  return upstreamReasonOf(customerFailureErrors(task))
}

function nodeReasonOf(
  errors: CustomerTaskError[],
  language: string
): CustomerErrorMessage {
  const upstream = upstreamReasonOf(errors)
  return upstream
    ? { kind: 'text', text: upstream }
    : errorMessageOf(errors, language)
}

/**
 * The one reason a failed node shows the customer (GENERATION-FEEDBACK-001): the provider's reason when Cloud attached
 * one, else Cloud's own message. Task information keeps both.
 */
export function customerNodeReason(
  task: CustomerTask,
  language: string
): CustomerErrorMessage {
  return nodeReasonOf(customerFailureErrors(task), language)
}

/** One failed result's number (from 1) and the reason the node would show for it alone. */
export interface CustomerResultReason {
  number: number
  reason: CustomerErrorMessage
}

/**
 * Why each failed result failed, in result order, when the failed results do not all give the same reason
 * (FAILURE-REASON-LIST-001): the node and task information then list one line per result, as the canvas does.
 * Null when they agree, and the task's own reason stands.
 */
export function customerDifferingResultReasons(
  task: CustomerTask,
  language: string
): CustomerResultReason[] | null {
  const reasons = task.outputs
    .filter((output) => output.executionStatus === 'CONFIRMED_FAILED')
    .sort((left, right) => left.outputIndex - right.outputIndex)
    .map((output) => ({
      number: output.outputIndex + 1,
      reason: nodeReasonOf(output.error ? [output.error] : [], language),
    }))
  const same = (left: CustomerErrorMessage, right: CustomerErrorMessage) =>
    left.kind === 'key'
      ? right.kind === 'key' && left.key === right.key
      : right.kind === 'text' && left.text === right.text
  return reasons.every(({ reason }) => same(reason, reasons[0].reason))
    ? null
    : reasons
}

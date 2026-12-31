/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { describe, expect, it } from 'vitest'

import {
  CUSTOMER_FALLBACK_ERROR_KEY,
  customerDifferingResultReasons,
  customerNodeReason,
} from '../customer-task-view'

const unknown = {
  code: 'PROVIDER_UNKNOWN_ERROR',
  messages: { zh: '生成失败。请稍后重试。', en: 'Generation failed.' },
  upstreamReason: '上游未提供可确认的具体失败原因。',
}
const rejected = {
  code: 'CUSTOMER_CAUSED',
  messages: { zh: '请求内容不符合该模型的要求。', en: 'Not allowed.' },
  upstreamReason: '输入文本审核未通过。',
}

const task = (
  outputs: Array<{
    outputIndex: number
    executionStatus: string
    error: typeof unknown | null
  }>
) => ({
  executionStatus: 'CONFIRMED_FAILED',
  derivedExecutionStatus: 'CONFIRMED_FAILED' as const,
  customerBillingStatus: 'RELEASED_FAILED',
  unknownDeadlineAt: null,
  platformIssue: null,
  releasedPoints: '0',
  billingFinalizedAt: null,
  taskError: null,
  outputs: outputs.map((output) => ({
    ...output,
    billingStatus: 'RELEASED_FAILED',
  })),
})

describe('customer task view failure reasons', () => {
  it('lists each failed result in result order when the reasons differ, as the canvas node does', () => {
    const differing = task([
      { outputIndex: 1, executionStatus: 'CONFIRMED_FAILED', error: rejected },
      { outputIndex: 2, executionStatus: 'SUCCEEDED', error: null },
      { outputIndex: 0, executionStatus: 'CONFIRMED_FAILED', error: unknown },
    ])
    expect(customerDifferingResultReasons(differing, 'zh')).toEqual([
      { number: 1, reason: { kind: 'text', text: unknown.upstreamReason } },
      { number: 2, reason: { kind: 'text', text: rejected.upstreamReason } },
    ])
  })

  it('keeps the task reason when every failed result gives the same one', () => {
    const same = task([
      { outputIndex: 0, executionStatus: 'CONFIRMED_FAILED', error: rejected },
      { outputIndex: 1, executionStatus: 'CONFIRMED_FAILED', error: rejected },
    ])
    expect(customerDifferingResultReasons(same, 'zh')).toBeNull()
    expect(customerNodeReason(same, 'zh')).toEqual({
      kind: 'text',
      text: rejected.upstreamReason,
    })
    const withoutReasons = task([
      { outputIndex: 0, executionStatus: 'CONFIRMED_FAILED', error: null },
      { outputIndex: 1, executionStatus: 'CONFIRMED_FAILED', error: null },
    ])
    expect(customerDifferingResultReasons(withoutReasons, 'zh')).toBeNull()
  })

  it('words a result without an upstream reason by its own message or the fallback', () => {
    const mixed = task([
      {
        outputIndex: 0,
        executionStatus: 'CONFIRMED_FAILED',
        error: { ...unknown, upstreamReason: '' },
      },
      { outputIndex: 1, executionStatus: 'CONFIRMED_FAILED', error: null },
    ])
    expect(customerDifferingResultReasons(mixed, 'en')).toEqual([
      { number: 1, reason: { kind: 'text', text: 'Generation failed.' } },
      { number: 2, reason: { kind: 'key', key: CUSTOMER_FALLBACK_ERROR_KEY } },
    ])
  })
})

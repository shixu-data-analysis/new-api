import { describe, expect, it } from 'vitest'

import {
  blankChannelDraft,
  buildProfile,
  channelDraftFrom,
  channelIssues,
  type ChannelDraft,
} from '../catalog-channel-draft'

// The automatic retry of a refused submission (advanced.request.submitRetry, DEPTH-VIDEO-001).
const contract = {
  openapi: '3.1.0',
  paths: {
    '/submit': { post: { operationId: 'submit' } },
    '/query': { post: { operationId: 'poll' } },
  },
}
const profileWith = (submitRetry: unknown) => ({
  id: 'x.y',
  kind: 'video.generate',
  workflow: 'async',
  operations: { submit: 'submit', poll: 'poll' },
  advanced: {
    request: {
      body: {},
      pollBody: { taskId: { $ref: 'request.taskId' } },
      submitRetry,
    },
    response: { businessCode: { path: '/code', success: [0] } },
  },
})
const retryOf = (profile: Record<string, unknown>) =>
  (profile.advanced as { request: { submitRetry?: unknown } }).request
    .submitRetry
const issuesOf = (change: Partial<ChannelDraft>) => {
  const draft = { ...blankChannelDraft('video.generate'), ...change }
  return channelIssues(draft).filter((issue) =>
    ['retryDelaySeconds', 'retryCodes', 'retryHttpStatuses'].includes(
      issue.path
    )
  )
}

describe('the retry of a refused submission in the Channel form', () => {
  it('opens a stored retry and writes it back unchanged, codes keeping their type', () => {
    const stored = {
      maxRetries: 2,
      delayMs: 1500,
      when: { businessCodes: ['0421', 503], httpStatuses: [429] },
    }
    const profile = profileWith(stored)
    const draft = channelDraftFrom(profile, contract)
    expect(draft).toMatchObject({
      retryTimes: '2',
      retryDelaySeconds: '1.5',
      retryAnyCode: false,
      retryCodes: '0421, 503',
      retryHttpStatuses: '429',
    })
    expect(retryOf(buildProfile(draft, profile, 'x'))).toEqual(stored)
  })

  it('writes any refusing code, and no retry when the count is cleared', () => {
    const profile = profileWith({
      maxRetries: 1,
      delayMs: 5000,
      when: { anyBusinessCode: true },
    })
    const draft = channelDraftFrom(profile, contract)
    expect(draft.retryAnyCode).toBe(true)
    expect(retryOf(buildProfile(draft, profile, 'x'))).toEqual({
      maxRetries: 1,
      delayMs: 5000,
      when: { anyBusinessCode: true },
    })
    expect(
      retryOf(buildProfile({ ...draft, retryTimes: '' }, profile, 'x'))
    ).toBeUndefined()
  })

  it('reports each problem at the field to fix', () => {
    const base = { retryTimes: '1', refusalCodePath: 'code', successCodes: '0' }
    expect(
      issuesOf({ ...base, retryDelaySeconds: '0.5', retryAnyCode: true })
    ).toEqual([
      {
        path: 'retryDelaySeconds',
        key: 'Enter {{min}} to {{max}} seconds',
        values: { min: 1, max: 60 },
      },
    ])
    expect(issuesOf({ ...base, retryCodes: '421, 421' })).toEqual([
      { path: 'retryCodes', key: 'List each code once' },
    ])
    expect(issuesOf({ ...base, retryHttpStatuses: '200' })).toEqual([
      {
        path: 'retryHttpStatuses',
        key: 'List 1 to 20 HTTP statuses from 400 to 599',
      },
    ])
    expect(issuesOf(base)).toEqual([
      { path: 'retryCodes', key: 'Choose which refusals are retried' },
    ])
  })

  // Refusal codes are read at the refusal code path; without one the form hides them and writes none.
  it('writes no refusal code condition without a refusal code path', () => {
    const draft = {
      ...blankChannelDraft('video.generate'),
      retryTimes: '1',
      retryAnyCode: true,
      retryCodes: '421',
      retryHttpStatuses: '429',
    }
    expect(retryOf(buildProfile(draft, null, 'x'))).toEqual({
      maxRetries: 1,
      delayMs: 5000,
      when: { httpStatuses: [429] },
    })
    expect(channelIssues(draft).map((issue) => issue.path)).not.toContain(
      'refusalCodePath'
    )
  })
})

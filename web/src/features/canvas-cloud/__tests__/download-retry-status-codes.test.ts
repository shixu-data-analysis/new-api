import { describe, expect, it } from 'vitest'

import {
  formatStatusCodes,
  parseStatusCodes,
  statusCodesTextSchema,
} from '../lib/download-retry-status-codes'

const issueOf = (text: string) =>
  statusCodesTextSchema.safeParse(text).error?.issues[0]?.message

describe('download retry status codes', () => {
  it('formats a list ascending and separated by commas', () => {
    expect(formatStatusCodes([503, 429, 500])).toBe('429, 500, 503')
    expect(formatStatusCodes([])).toBe('')
  })

  it('parses codes separated by ASCII or full-width commas into an ascending list', () => {
    expect(parseStatusCodes(' 503，429 , 500 ')).toEqual([429, 500, 503])
    expect(parseStatusCodes('')).toEqual([])
  })

  it('accepts empty text and the bounds 400 and 599', () => {
    expect(issueOf('')).toBeUndefined()
    expect(issueOf('400, 599')).toBeUndefined()
  })

  it('refuses a code below 400, above 599 or not an integer', () => {
    for (const text of ['399', '600', '502.5', 'abc']) {
      expect(issueOf(text), text).toBe(
        'Enter HTTP statuses from 400 to 599, separated by commas'
      )
    }
  })

  it('refuses a code listed twice', () => {
    expect(issueOf('502, 502')).toBe('List each status once')
  })
})

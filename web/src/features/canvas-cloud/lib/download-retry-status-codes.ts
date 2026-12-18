import * as z from 'zod'

import { toList } from '../catalog-channel-draft'

// Cloud's bounds of the execution policy's download retry status codes (OUTPUT-DOWNLOAD-RETRY-001).
const MIN_STATUS = 400
const MAX_STATUS = 599

/** The codes as administrators read and type them: ascending, separated by commas. */
export function formatStatusCodes(codes: readonly number[]): string {
  return [...codes].sort((left, right) => left - right).join(', ')
}

/** The codes of text that `statusCodesTextSchema` accepted, ascending as Cloud stores them. */
export function parseStatusCodes(text: string): number[] {
  return toList(text)
    .map(Number)
    .sort((left, right) => left - right)
}

/** As Cloud checks: distinct integers from 400 to 599; empty text is an empty list. */
export const statusCodesTextSchema = z.string().superRefine((text, context) => {
  const codes = toList(text).map(Number)
  if (
    codes.some(
      (code) =>
        !Number.isInteger(code) || code < MIN_STATUS || code > MAX_STATUS
    )
  ) {
    context.addIssue({
      code: 'custom',
      message: 'Enter HTTP statuses from 400 to 599, separated by commas',
    })
    return
  }
  if (new Set(codes).size !== codes.length) {
    context.addIssue({ code: 'custom', message: 'List each status once' })
  }
})

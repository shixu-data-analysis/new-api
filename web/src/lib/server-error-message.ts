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
const serverErrorMessageKeys = {
  TOKEN_CATEGORY_ASSUMPTIONS_REQUIRED:
    'Enter the additional cost and risk buffer for this Token category.',
  AUTH_SESSION_LIMIT:
    'Too many active login sessions. On a device where you are already signed in, open Login sessions and use “Sign out other sessions” to revoke them. If you cannot access a signed-in device, reset your password to sign out all sessions.',
  AUTH_SESSION_ISSUANCE_LIMIT:
    'Too many login sessions were created recently. Please wait for the rolling window to pass, then try again.',
  TELEGRAM_BIND_DISABLED: 'Telegram binding is disabled.',
  TELEGRAM_BIND_INVALID_REQUEST:
    'The Telegram authorization request is invalid or expired.',
  TELEGRAM_BIND_FLOW_INVALID:
    'This Telegram binding request has expired or has already been used.',
  TELEGRAM_BIND_SESSION_INVALID:
    'The login session that started this Telegram binding is no longer valid.',
  TELEGRAM_BIND_ALREADY_BOUND: 'This Telegram account is already bound.',
  TELEGRAM_BIND_USER_DELETED: 'This user account no longer exists.',
  TELEGRAM_BIND_USER_DISABLED: 'This user account is disabled.',
  TELEGRAM_BIND_INTERNAL_ERROR: 'Telegram binding failed. Please try again.',
  RECHARGE_CODE_ALREADY_REDEEMED: 'This recharge code has already been used.',
  RECHARGE_CODE_UNAVAILABLE:
    'This recharge code is invalid, expired, or unavailable.',
} as const

const modelPricingErrorMessageKeys = {
  TOKEN_CATEGORY_ASSUMPTIONS_REQUIRED:
    'Enter the additional cost and risk buffer for this Token category.',
  STALE_PREVIEW:
    'Pricing changed after this preview. Create a new preview and review it again.',
  IDEMPOTENCY_CONFLICT:
    'This publication request conflicts with an earlier request. Create a new preview and try again.',
  INVALID_STATE_TRANSITION:
    'The pricing state changed. Refresh the model pricing and review the current state.',
  NOT_FOUND:
    'The pricing record no longer exists. Refresh the model pricing and try again.',
  VALIDATION_FAILED:
    'The pricing request is no longer valid. Review the fields and create a new preview.',
  FORBIDDEN: 'No permission to perform this action',
} as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

function serverErrorPayload(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null

  const response = value.response
  if (isRecord(response) && isRecord(response.data)) {
    return response.data
  }
  return value
}

export function getServerErrorStatus(value: unknown): number | null {
  if (!isRecord(value) || !isRecord(value.response)) return null
  const status = value.response.status
  return typeof status === 'number' ? status : null
}

export function getServerErrorCode(value: unknown): string | null {
  const payload = serverErrorPayload(value)
  return payload && typeof payload.code === 'string' ? payload.code : null
}

/** The input a validation error names (`details.field`), so a form can show it in place. */
export function getServerErrorField(value: unknown): string | null {
  const details = serverErrorPayload(value)?.details
  return isRecord(details) && typeof details.field === 'string'
    ? details.field
    : null
}

export function getServerErrorMessageKey(value: unknown): string | null {
  const code = getServerErrorCode(value)
  if (!code) return null

  return (
    serverErrorMessageKeys[code as keyof typeof serverErrorMessageKeys] ?? null
  )
}

export function getModelPricingServerErrorMessageKey(
  value: unknown
): string | null {
  const code = getServerErrorCode(value)
  if (!code) return null
  return (
    modelPricingErrorMessageKeys[
      code as keyof typeof modelPricingErrorMessageKeys
    ] ?? null
  )
}

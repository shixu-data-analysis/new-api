/* Copyright (C) 2023-2026 QuantumNous; licensed under GNU AGPL v3 or later. */
import type { TFunction } from 'i18next'

import { taskErrorCategoryLabels } from './task-error-categories'
import type { TaskOutputOutcome } from './task-output-outcomes'

function retrievalReason(
  retrieval: NonNullable<TaskOutputOutcome['retrieval']>,
  t: TFunction
): string {
  const { httpStatus, failure } = retrieval.lastDetails
  if (typeof httpStatus === 'number') {
    return t('HTTP {{status}}', { status: httpStatus })
  }
  if (failure === 'TIMEOUT') return t('Connection timed out')
  if (failure === 'CONNECTION') return t('Connection failed')
  return t(
    taskErrorCategoryLabels[retrieval.lastReasonCode] ??
      'Unknown error category'
  )
}

/** The reason of the last failure, then the connection's own code and the host it happened at. */
export function retrievalDetail(
  retrieval: NonNullable<TaskOutputOutcome['retrieval']>,
  t: TFunction
): string {
  const { errorCode, host } = retrieval.lastDetails
  return [retrievalReason(retrieval, t), errorCode, host]
    .filter(Boolean)
    .join(' · ')
}

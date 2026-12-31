/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { CanvasAdminTaskStatus } from './types'

/** What administrators read for a task or one of its results; Cloud works the status out. */
export const adminTaskStatusLabels: Record<CanvasAdminTaskStatus, string> = {
  QUEUED: 'Queued',
  GENERATING: 'Generating',
  DOWNLOAD_RETRYING: 'Retrying the download',
  UNKNOWN: 'Result pending confirmation',
  SUCCEEDED: 'Succeeded',
  PARTIAL_SUCCESS: 'Partial success',
  CONFIRMED_FAILED: 'Confirmed failed',
  NOT_RETRIEVED: 'No result retrieved',
}

/** The recorded execution statuses, as the operation log and the provider call history name them. */
export const executionLabels: Record<string, string> = {
  ACCEPTED: 'Accepted',
  PROCESSING: 'Processing',
  SUCCEEDED: 'Succeeded',
  CONFIRMED_FAILED: 'Confirmed failed',
  UNKNOWN: 'Result pending confirmation',
}

export const billingLabels: Record<string, string> = {
  FROZEN: 'Frozen',
  SETTLED: 'Settled',
  RELEASED_FAILED: 'Released after failure',
  RELEASED_TIMEOUT: 'Released after timeout',
}

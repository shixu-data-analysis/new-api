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
import { api } from '@/lib/api'

import type { CanvasPage } from './types'

// CONTENT-GUARD-001: 客户管理 › 内容拦截. Cloud pauses a customer's submissions of one model after similar content was
// rejected by the provider's content review several times in a row, and records each refused submission.

const base = '/canvas-api/v1/web/admin/content-guard'

export interface ContentGuardSettingsInput {
  enabled: boolean
  /** Rejections of similar content in a row that start a pause. */
  rejections: number
  /** Text similarity, in percent, from which two prompts count as the same content. */
  similarityPercent: number
  /** The counted rejections must fall within this many hours, from the oldest one's acceptance to the newest one's rejection. */
  windowHours: number
  pauseHours: number
  /** What the customer is shown; empty uses the client's built-in text. */
  message: string
}

export interface ContentGuardSettings extends ContentGuardSettingsInput {
  version: number | null
  effectiveAt: string | null
}

export interface ContentGuardBlock {
  id: string
  blockedAt: string
  customer: {
    id: string
    newApiUserId: string | null
    username: string | null
    emailMasked: string | null
  }
  modelKey: string
  modelDisplayName: string
  promptExcerpt: string
  inputAssetCount: number
  rejectedTaskIds: string[]
  /** How alike the submission was to each rejected task, in the same order; null on blocks recorded before it was kept. */
  similarityPercents: number[] | null
  pausedUntil: string
}

export interface ContentGuardComparedTask {
  id: string
  submittedAt: string
  similarityPercent: number
  text: string
}

export interface ContentGuardComparison {
  text: string
  inputAssetCount: number
  rejectedTasks: ContentGuardComparedTask[]
}

export const contentGuardQueryKeys = {
  blocks: ['canvas-cloud', 'admin', 'content-guard', 'blocks'] as const,
  comparison: (blockId: string) =>
    ['canvas-cloud', 'admin', 'content-guard', 'comparison', blockId] as const,
  settings: ['canvas-cloud', 'admin', 'content-guard', 'settings'] as const,
}

export async function getContentGuardBlocks(
  query: { page: number; pageSize: number },
  signal?: AbortSignal
): Promise<CanvasPage<ContentGuardBlock>> {
  return (
    await api.get<CanvasPage<ContentGuardBlock>>(`${base}/blocks`, {
      params: query,
      signal,
    })
  ).data
}

/** Null when the block was recorded before the submitted text was kept. */
export async function getContentGuardComparison(
  blockId: string,
  signal?: AbortSignal
): Promise<ContentGuardComparison | null> {
  return (
    await api.get<{ comparison: ContentGuardComparison | null }>(
      `${base}/blocks/${encodeURIComponent(blockId)}/comparison`,
      { signal, skipErrorHandler: true }
    )
  ).data.comparison
}

export async function getContentGuardSettings(
  signal?: AbortSignal
): Promise<ContentGuardSettings> {
  return (await api.get<ContentGuardSettings>(`${base}/settings`, { signal }))
    .data
}

export async function setContentGuardSettings(
  input: ContentGuardSettingsInput
): Promise<ContentGuardSettings> {
  return (
    await api.put<ContentGuardSettings>(`${base}/settings`, input, {
      skipErrorHandler: true,
    })
  ).data
}

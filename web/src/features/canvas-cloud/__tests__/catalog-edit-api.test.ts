/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { describe, expect, it, vi } from 'vitest'

import { getCurrentCatalog } from '../catalog-edit-api'

const mocks = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/api', () => ({ api: mocks }))

const stored = (paramSchema: Record<string, unknown>) => ({
  productKey: 'p.video.m',
  release: { publicInteraction: { paramSchema, defaultParams: {} } },
})

// CATALOG-QUALITY-ORDER-001: every editor reads the current catalog through here.
describe('current catalog read by the editors', () => {
  it('gives every model its choices in order, whatever order they were saved in', async () => {
    mocks.get.mockResolvedValue({
      data: {
        bundle: {
          models: [
            stored({
              qualities: ['720P', '480P', '1080P'],
              aspectRatios: ['9:16', '1:1', '16:9'],
              durationRange: { min: 4, max: 15 },
            }),
          ],
        },
        versions: { models: { 'p.video.m': 1 } },
      },
    })
    const catalog = await getCurrentCatalog()
    expect(
      catalog.bundle.models[0]?.release.publicInteraction.paramSchema
    ).toEqual({
      qualities: ['480P', '720P', '1080P'],
      aspectRatios: ['16:9', '1:1', '9:16'],
      durationRange: { min: 4, max: 15 },
    })
    expect(catalog.versions).toEqual({ models: { 'p.video.m': 1 } })
  })
})

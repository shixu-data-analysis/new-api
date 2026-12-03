/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import './canvas-preview.css'
import './canvas-upscale-preview.css'
import { videoDepthPanelRules } from '@pixmiao/model-catalog/display-rules'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { CanvasPreviewSegmented } from './CanvasPreviewSegmented'

// Source lengths the preview can stand in for: a usual reference clip, and one long enough to pass most limits.
const DEPTH_SOURCES: Array<[string, number]> = [
  ['0:10', 10_000],
  ['0:45', 45_000],
]

/**
 * The depth motion capture panel of the canvas video toolbar (DEPTH-VIDEO-001), where a depth model appears instead of
 * the generation panel. It keeps the toolbar panel layout of the upscale preview; there is no resolution to choose, the
 * result keeps the source's size. The seconds and the length limit are the shared depth rules, as on the canvas.
 */
export function CanvasDepthPreview(props: { model: CatalogModelDefinition }) {
  const { t } = useTranslation()
  const [sourceName, setSourceName] = useState(DEPTH_SOURCES[0][0])
  const durationMs =
    DEPTH_SOURCES.find(([name]) => name === sourceName)?.[1] ??
    DEPTH_SOURCES[0][1]
  const { duration } = videoDepthPanelRules(
    props.model.release.publicInteraction,
    { durationMs }
  )
  return (
    <>
      <div className='catalog-canvas catalog-canvas-upscale'>
        <CanvasPreviewSegmented
          title={t('Source video (preview)')}
          options={DEPTH_SOURCES.map(([name]) => [name, name])}
          value={sourceName}
          onPick={setSourceName}
        />
        <div className='catalog-canvas-upscale-header'>
          <strong>{t('Depth motion capture')}</strong>
          <span>{t('Length {{length}}', { length: sourceName })}</span>
        </div>
        <section>
          <strong>{t('Model')}</strong>
          <div className='catalog-canvas-upscale-select'>
            {props.model.displayName || t('(unnamed model)')}
          </div>
        </section>
        <div className='catalog-canvas-upscale-row'>
          <span>{t('Billed length')}</span>
          <strong>
            {'seconds' in duration
              ? t('{{seconds}} s', { seconds: duration.seconds })
              : '—'}
          </strong>
        </div>
        {'problem' in duration && duration.problem === 'too-long' ? (
          <p className='catalog-canvas-hint'>
            {t("Longer than this model's limit of {{seconds}} seconds", {
              seconds: duration.limitSeconds,
            })}
          </p>
        ) : null}
        {'problem' in duration && duration.problem === 'too-short' ? (
          <p className='catalog-canvas-hint'>
            {t("Shorter than this model's minimum of {{seconds}} seconds", {
              seconds: duration.limitSeconds,
            })}
          </p>
        ) : null}
        <div className='catalog-canvas-upscale-row'>
          <span>{t('Points')}</span>
          <strong>{t('Per second of the source, by the price')}</strong>
        </div>
        <div className='catalog-canvas-upscale-confirm'>
          {t('Start depth motion capture')}
        </div>
      </div>
      <p className='catalog-canvas-note'>
        {t(
          'The video node toolbar offers this model under Depth motion capture; it is not in the generation panel and sends no prompt.'
        )}
      </p>
    </>
  )
}

/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { videoDepthPanelRules } from '@pixmiao/model-catalog/display-rules'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { CanvasVideoToolPreview } from './CanvasVideoToolPreview'

// Source lengths the preview can stand in for: a usual reference clip, and one long enough to pass most limits.
const DEPTH_SOURCES: Array<[string, number]> = [
  ['0:10', 10_000],
  ['0:45', 45_000],
]

/**
 * The depth motion capture panel of the canvas video toolbar (DEPTH-VIDEO-001), where a depth model appears instead of
 * the generation panel. There is no resolution to choose: the result's size follows the source, which the canvas sends at most 540 on the short edge. The seconds and the length
 * limit are the shared depth rules, as on the canvas.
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
    <CanvasVideoToolPreview
      model={props.model}
      title={t('Depth motion capture')}
      sources={DEPTH_SOURCES.map(([name]) => name)}
      source={sourceName}
      onPickSource={setSourceName}
      length={sourceName}
      confirm={t('Start depth motion capture')}
      startable={'seconds' in duration}
      note={t(
        'The video node toolbar offers this model under Depth motion capture; it is not in the generation panel and sends no prompt.'
      )}
    >
      <div className='catalog-canvas-video-tool-row'>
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
    </CanvasVideoToolPreview>
  )
}

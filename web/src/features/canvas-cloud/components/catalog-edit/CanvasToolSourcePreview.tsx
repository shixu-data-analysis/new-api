/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import {
  toolSourcePanelRules,
  type GenerationPanelRules,
} from '@pixmiao/model-catalog/display-rules'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { CanvasToolPreview } from './CanvasToolPreview'

// Source lengths the preview can stand in for: a usual clip, and one long enough to pass most limits.
const TOOL_SOURCES: Array<[string, number]> = [
  ['0:10', 10_000],
  ['0:45', 45_000],
]

type SourceTool = Exclude<
  NonNullable<GenerationPanelRules['toolOperation']>,
  { name: 'upscale' }
>

/**
 * The toolbar panel of an operation without resolution tiers: depth motion capture and dubbing on a video node
 * (DEPTH-VIDEO-001, SEED-AUDIO-002), separation on an audio node. The result's size follows the source; the seconds and
 * the length limit are the shared rules, as on the canvas.
 */
export function CanvasToolSourcePreview(props: {
  model: CatalogModelDefinition
  tool: SourceTool
  rules: GenerationPanelRules
}) {
  const { t } = useTranslation()
  const [sourceName, setSourceName] = useState(TOOL_SOURCES[0][0])
  const durationMs =
    TOOL_SOURCES.find(([name]) => name === sourceName)?.[1] ??
    TOOL_SOURCES[0][1]
  const { duration } = toolSourcePanelRules(
    props.model.release.publicInteraction,
    { durationMs }
  )
  const panel = {
    depth: {
      title: t('Depth motion capture'),
      confirm: t('Start depth motion capture'),
      note: t(
        'The video node toolbar offers this model under Depth motion capture; it is not in the generation panel and sends no prompt.'
      ),
    },
    dub: {
      title: t('Dubbing'),
      confirm: t('Start dubbing'),
      note: t(
        'The video node toolbar offers this model under Dubbing; it is not in the generation panel and sends each chosen target language as its own task.'
      ),
    },
    separate: {
      title: t('Separation'),
      confirm: t('Start separation'),
      note: t(
        'The audio node toolbar offers this model under Separation; it is not in the generation panel and makes a result per returned track.'
      ),
    },
  }[props.tool.name]
  // A track count the administrator has not filled in yet reads as unknown.
  const separation =
    props.tool.name === 'separate' ? props.tool.settings : undefined
  const trackCount = (count: number | undefined) => count ?? '—'
  // The canvas does not start a separation without its 分轨要求, which starts as the default prompt.
  const missingPrompt = Boolean(
    separation && !props.rules.defaultPrompt?.trim()
  )
  // Nor a dub without a target language to choose.
  const missingLanguages =
    props.tool.name === 'dub' && !props.rules.dubLanguages?.values.length
  let note = panel.note
  if (missingPrompt) note = t('Fill in the default prompt')
  else if (missingLanguages) note = t('Add the target language options')
  // A separation settles the seconds of the tracks the upstream returns, as the canvas says; the others bill the source.
  let billedLength = '—'
  if (props.tool.name === 'separate') {
    billedLength = t('By the actual track length')
  } else if ('seconds' in duration) {
    billedLength = t('{{seconds}} s', { seconds: duration.seconds })
  }
  return (
    <CanvasToolPreview
      model={props.model}
      sourceTitle={
        props.tool.sourceKind === 'audio'
          ? t('Source audio (preview)')
          : t('Source video (preview)')
      }
      title={panel.title}
      points={
        props.tool.name === 'separate'
          ? t(
              'Holds the source length times {{count}} tracks and settles the seconds the upstream bills',
              { count: trackCount(separation?.estimatedTracks) }
            )
          : t('Per second of the source, by the price')
      }
      sources={TOOL_SOURCES.map(([name]) => name)}
      source={sourceName}
      onPickSource={setSourceName}
      length={sourceName}
      confirm={panel.confirm}
      startable={'seconds' in duration && !missingPrompt && !missingLanguages}
      note={note}
    >
      {props.tool.name === 'separate' ? (
        <>
          <section>
            <strong>{props.rules.promptLabel ?? t('Prompt text')}</strong>
            <div className='catalog-canvas-tool-text'>
              {props.rules.defaultPrompt ?? ''}
            </div>
          </section>
          <div className='catalog-canvas-tool-row'>
            <span>{t('Tracks')}</span>
            <strong>
              {t('Up to {{count}} tracks', {
                count: trackCount(separation?.maxTracks),
              })}
            </strong>
          </div>
        </>
      ) : null}
      {props.rules.dubLanguages ? (
        <div className='catalog-canvas-tool-row'>
          <span>{props.rules.dubLanguages.label}</span>
          <strong>
            {t('{{count}} to choose from', {
              count: props.rules.dubLanguages.values.length,
            })}
          </strong>
        </div>
      ) : null}
      <div className='catalog-canvas-tool-row'>
        <span>{t('Billed length')}</span>
        <strong>{billedLength}</strong>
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
    </CanvasToolPreview>
  )
}

/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import './canvas-preview.css'
import './canvas-video-tool-preview.css'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import type { CatalogModelDefinition } from '../../catalog-edit-types'
import { CanvasPreviewSegmented } from './CanvasPreviewSegmented'

/**
 * A panel of the canvas video toolbar (upscale, depth motion capture), where a toolbar model appears instead of the
 * generation panel: the preview source, the header with the source length, the model, the operation's own rows, the
 * per-second points, the confirm button and a note on where the model is offered. The confirm button looks unavailable
 * when the canvas would not let this source start, as the canvas disables its own.
 */
export function CanvasVideoToolPreview(props: {
  model: CatalogModelDefinition
  title: string
  sources: string[]
  source: string
  onPickSource: (name: string) => void
  length: string
  confirm: string
  startable: boolean
  note: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <>
      <div className='catalog-canvas catalog-canvas-video-tool'>
        <CanvasPreviewSegmented
          title={t('Source video (preview)')}
          options={props.sources.map((name) => [name, name])}
          value={props.source}
          onPick={props.onPickSource}
        />
        <div className='catalog-canvas-video-tool-header'>
          <strong>{props.title}</strong>
          <span>{t('Length {{length}}', { length: props.length })}</span>
        </div>
        <section>
          <strong>{t('Model')}</strong>
          <div className='catalog-canvas-video-tool-select'>
            {props.model.displayName || t('(unnamed model)')}
          </div>
        </section>
        {props.children}
        <div className='catalog-canvas-video-tool-row'>
          <span>{t('Points')}</span>
          <strong>{t('Per second of the source, by the price')}</strong>
        </div>
        <div
          className={`catalog-canvas-video-tool-confirm${props.startable ? '' : ' is-unavailable'}`}
          aria-disabled={!props.startable}
        >
          {props.confirm}
        </div>
      </div>
      <p className='catalog-canvas-note'>{props.note}</p>
    </>
  )
}

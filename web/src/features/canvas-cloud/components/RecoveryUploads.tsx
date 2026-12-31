/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { FileAudio, FileImage, FileVideo, FolderUp, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

import { recoveryResultLabelKeys } from '../result-recovery'
import type { CanvasAdminResultRecoveryOptions } from '../types'
import type {
  PickedRecoveryFile,
  RecoveryUploadsState,
} from '../use-recovery-uploads'

type MediaType = CanvasAdminResultRecoveryOptions['mediaType']

const icons = { IMAGE: FileImage, VIDEO: FileVideo, AUDIO: FileAudio }
const chooseLabels: Record<MediaType, string> = {
  IMAGE: 'Choose images or drop them here',
  VIDEO: 'Choose videos or drop them here',
  AUDIO: 'Choose audio files or drop them here',
}
const unusableLabels: Record<MediaType, string> = {
  IMAGE: 'Only image files up to 512 MB can be chosen',
  VIDEO: 'Only video files up to 512 MB can be chosen',
  AUDIO: 'Only audio files up to 512 MB can be chosen',
}

/** Files from the administrator's computer, each named for the result it is. */
export function RecoveryUploads(props: {
  options: CanvasAdminResultRecoveryOptions
  state: RecoveryUploadsState
  /** The chosen results changed, so typed points no longer apply. */
  onChange: () => void
}) {
  const { t } = useTranslation()
  const { options, state } = props
  const { mediaType } = options
  const targets = state.unsplit
    ? []
    : options.targets.map((target) => ({
        ...target,
        label: t(recoveryResultLabelKeys[mediaType], {
          count: target.outputIndex + 1,
        }),
      }))
  const add = (files: File[]) => {
    if (files.length === 0) return
    const { unusable, tooMany } = state.add(files)
    if (unusable) toast.error(t(unusableLabels[mediaType]))
    if (tooMany) {
      toast.error(t('More files than results. The extra ones were not added.'))
    }
    props.onChange()
  }
  return (
    <div className='space-y-2'>
      {state.files.map((item) => (
        <PickedFile
          key={item.id}
          item={item}
          mediaType={mediaType}
          targets={targets}
          onMove={(outputIndex) => {
            state.move(item.id, outputIndex)
            props.onChange()
          }}
          onRemove={() => {
            state.remove(item.id)
            props.onChange()
          }}
        />
      ))}
      {state.free.length > 0 ? (
        <FileDrop
          label={t(chooseLabels[mediaType])}
          hint={
            state.free.length > 1
              ? t('Up to {{count}} files, 512 MB each', {
                  count: state.free.length,
                })
              : t('Up to 512 MB')
          }
          accept={`${mediaType.toLowerCase()}/*`}
          multiple={state.free.length > 1}
          compact={state.files.length > 0}
          onFiles={add}
        />
      ) : null}
    </div>
  )
}

/** The upload area of the Catalog import: the whole box opens the picker and takes dropped files. */
function FileDrop(props: {
  label: string
  hint: string
  accept: string
  multiple: boolean
  /** Files are chosen already: one line to add more. */
  compact: boolean
  onFiles: (files: File[]) => void
}) {
  const { t } = useTranslation()
  const [over, setOver] = useState(false)
  return (
    <label
      className={cn(
        'hover:bg-muted/40 focus-within:ring-ring flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-4 text-center transition-colors focus-within:ring-2',
        props.compact ? 'py-2.5' : 'py-8',
        over && 'border-primary bg-muted/40'
      )}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        props.onFiles([...event.dataTransfer.files])
      }}
    >
      {props.compact ? null : (
        <FolderUp aria-hidden='true' className='text-muted-foreground size-7' />
      )}
      <span className='text-sm font-medium'>
        {props.compact ? t('Add more files') : props.label}
      </span>
      {props.compact ? null : (
        <span className='text-muted-foreground text-xs'>{props.hint}</span>
      )}
      <input
        type='file'
        className='sr-only'
        accept={props.accept}
        multiple={props.multiple}
        onChange={(event) => {
          props.onFiles([...(event.target.files ?? [])])
          // The same file can be chosen again after it was removed.
          event.target.value = ''
        }}
      />
    </label>
  )
}

function PickedFile(props: {
  item: PickedRecoveryFile
  mediaType: MediaType
  targets: Array<{
    outputIndex: number
    upstreamTaskId: string | null
    label: string
  }>
  onMove: (outputIndex: number) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const { file, outputIndex } = props.item
  return (
    <div className='flex items-center gap-2.5 rounded-lg border p-1.5'>
      <span className='bg-muted grid size-9 shrink-0 place-items-center overflow-hidden rounded-md'>
        <FilePreview file={file} mediaType={props.mediaType} />
      </span>
      <span className='min-w-0 flex-1 truncate text-sm' title={file.name}>
        {file.name}
      </span>
      {props.targets.length > 1 ? (
        <Select
          value={String(outputIndex)}
          items={props.targets.map((target) => ({
            value: String(target.outputIndex),
            label: target.label,
          }))}
          onValueChange={(value) => props.onMove(Number(value))}
        >
          <SelectTrigger
            size='sm'
            className='min-w-24 shrink-0'
            aria-label={t('The result {{name}} is', { name: file.name })}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent
            align='end'
            alignItemWithTrigger={false}
            className='w-auto'
          >
            <SelectGroup>
              {props.targets.map((target) => (
                <SelectItem
                  key={target.outputIndex}
                  value={String(target.outputIndex)}
                >
                  {target.label}
                  {target.upstreamTaskId ? (
                    <span className='text-muted-foreground font-mono text-xs'>
                      {target.upstreamTaskId}
                    </span>
                  ) : null}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ) : null}
      <Button
        type='button'
        variant='ghost'
        size='icon-sm'
        aria-label={t('Remove {{value}}', { value: file.name })}
        onClick={props.onRemove}
      >
        <Trash2 aria-hidden='true' />
      </Button>
    </div>
  )
}

/** The picture or the first frame of a file, or an icon when the browser cannot show it. */
function FilePreview(props: { file: File; mediaType: MediaType }) {
  const { file, mediaType } = props
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (mediaType === 'AUDIO') return
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file, mediaType])
  const media = {
    className: 'size-full object-cover',
    onError: () => setUrl(null),
  }
  if (url && mediaType === 'IMAGE') return <img {...media} src={url} alt='' />
  if (url) return <video {...media} src={url} muted preload='metadata' />
  const Icon = icons[mediaType]
  return <Icon aria-hidden='true' className='text-muted-foreground size-5' />
}

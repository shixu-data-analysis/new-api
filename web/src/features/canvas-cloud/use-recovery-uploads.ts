/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useEffect, useRef, useState } from 'react'

import { issueCanvasTaskRecoveryUpload, uploadIssuedCanvasFile } from './api'
import { fileDigests } from './lib/file-digests'
import { RECOVERY_UPLOAD_MAX_BYTES } from './result-recovery'
import type { CanvasAdminResultRecoveryOptions } from './types'

export interface PickedRecoveryFile {
  id: string
  name: string
  /** Null for a file Cloud kept from a delivery that failed; its id is the one Cloud names it by. */
  file: File | null
  /** The result this file is. */
  outputIndex: number
}

/**
 * The files an administrator picked for a recovery, each for one result. They are uploaded only when the request is sent;
 * one already uploaded is not sent again by a second try, also after the dialog was closed.
 */
export function useRecoveryUploads(
  taskId: string,
  options: CanvasAdminResultRecoveryOptions
) {
  const [picked, setPicked] = useState<PickedRecoveryFile[]>(() =>
    options.uploads.map((kept) => ({
      id: kept.fileId,
      name: kept.fileName,
      file: null,
      outputIndex: kept.outputIndex,
    }))
  )
  /** Files uploaded so far while the request is being sent. */
  const [progress, setProgress] = useState<{
    done: number
    total: number
  } | null>(null)
  const uploaded = useRef(new Map<string, string>())
  const uploading = useRef<AbortController>(null)
  // Closing the dialog ends the upload, so nothing is delivered afterwards.
  useEffect(() => () => uploading.current?.abort(), [])

  const unsplit = options.maxTracks !== null
  // The tracks of a separation have no result of their own yet: the files take positions 0, 1, 2 and so on. For any other
  // task a file whose result no longer waits is left out.
  const files = unsplit
    ? picked.map((item, outputIndex) => ({ ...item, outputIndex }))
    : picked.filter((item) =>
        options.targets.some(
          (target) => target.outputIndex === item.outputIndex
        )
      )
  const free = unsplit
    ? Array.from(
        { length: (options.maxTracks as number) - files.length },
        (_, index) => files.length + index
      )
    : options.targets
        .map((target) => target.outputIndex)
        .filter((index) => !files.some((item) => item.outputIndex === index))

  /** Gives the files to the results without one, in order; says which kind of file was left out. */
  const add = (added: File[]): { unusable: boolean; tooMany: boolean } => {
    const usable = added.filter(
      (file) =>
        // A file the browser does not know has no type; the executor reads the content either way.
        (file.type === '' ||
          file.type.startsWith(`${options.mediaType.toLowerCase()}/`)) &&
        file.size > 0 &&
        file.size <= RECOVERY_UPLOAD_MAX_BYTES
    )
    setPicked([
      ...files,
      ...usable.slice(0, free.length).map((file, index) => ({
        id: crypto.randomUUID(),
        name: file.name,
        file,
        outputIndex: free[index],
      })),
    ])
    return {
      unusable: usable.length < added.length,
      tooMany: usable.length > free.length,
    }
  }
  const remove = (id: string) =>
    setPicked(files.filter((item) => item.id !== id))
  /** Names the result of a file; the file that had it takes the other's. */
  const move = (id: string, outputIndex: number) => {
    const from = files.find((item) => item.id === id)?.outputIndex
    if (from === undefined) return
    setPicked(
      files.map((item) => {
        if (item.id === id) return { ...item, outputIndex }
        return item.outputIndex === outputIndex
          ? { ...item, outputIndex: from }
          : item
      })
    )
  }
  /** Uploads the files one after another and returns them as Cloud names them. */
  const upload = async (): Promise<
    Array<{ outputIndex: number; fileId: string }>
  > => {
    const controller = new AbortController()
    uploading.current = controller
    const { signal } = controller
    const items: Array<{ outputIndex: number; fileId: string }> = []
    try {
      for (const { id, file, outputIndex } of files) {
        setProgress({ done: items.length, total: files.length })
        let fileId = file ? uploaded.current.get(id) : id
        if (file && !fileId) {
          const digests = await fileDigests(file)
          signal.throwIfAborted()
          const issued = await issueCanvasTaskRecoveryUpload(taskId, {
            fileName: file.name,
            sizeBytes: file.size,
            ...digests,
          })
          await uploadIssuedCanvasFile(issued.upload, file, signal)
          fileId = issued.fileId
          uploaded.current.set(id, fileId)
        }
        signal.throwIfAborted()
        items.push({ outputIndex, fileId: fileId as string })
      }
      return items
    } finally {
      setProgress(null)
    }
  }
  /** Cloud no longer keeps the uploaded files: the next try uploads them again, as far as the browser has them. */
  const forget = () => {
    uploaded.current.clear()
    setPicked(files.filter((item) => item.file !== null))
  }

  return { files, free, unsplit, progress, add, remove, move, upload, forget }
}

export type RecoveryUploadsState = ReturnType<typeof useRecoveryUploads>

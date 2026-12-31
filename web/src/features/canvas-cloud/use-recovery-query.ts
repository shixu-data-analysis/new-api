/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { requestCanvasTaskRecoveryQuery } from './api'
import type {
  CanvasAdminResultRecoveryOptions,
  CanvasAdminTaskRecoveryQuery,
} from './types'

export type RecoveryQueryError =
  | 'empty'
  | 'taken'
  /** Cloud does not say which of several IDs it is. */
  | 'one-taken'
  | 'changed'
  | 'failed'

/**
 * Looking results up by upstream task ID: the entered IDs, what the latest query of the task found for them, and which of
 * the found results to deliver. The task carries the query, so an outcome also survives closing the dialog.
 */
export function useRecoveryQuery(
  taskId: string,
  options: CanvasAdminResultRecoveryOptions,
  latest: CanvasAdminTaskRecoveryQuery | null
) {
  const queryClient = useQueryClient()
  const [entered, setEntered] = useState<Record<number, string>>({})
  const [excluded, setExcluded] = useState<number[]>([])
  const [error, setError] = useState<RecoveryQueryError | null>(null)

  const rows = options.targets.map((target) => ({
    outputIndex: target.outputIndex,
    id:
      entered[target.outputIndex] ??
      latest?.items.find((item) => item.outputIndex === target.outputIndex)
        ?.upstreamTaskId ??
      target.upstreamTaskId ??
      '',
  }))
  // The tracks of a separation that has not split yet are all found with the one ID of its first result.
  const idOf = (outputIndex: number) =>
    (options.maxTracks === null
      ? rows.find((row) => row.outputIndex === outputIndex)
      : rows[0]
    )?.id.trim()
  // An outcome belongs to the ID it was asked with, so changing the ID hides it.
  const results = (latest?.items ?? []).filter(
    (item) => idOf(item.outputIndex) === item.upstreamTaskId
  )
  const chosen =
    latest?.status === 'APPLIED'
      ? results
          .filter((item) => item.file && !excluded.includes(item.outputIndex))
          .map((item) => item.outputIndex)
      : []

  const request = useMutation({
    mutationFn: (
      items: Array<{ outputIndex: number; upstreamTaskId: string }>
    ) => requestCanvasTaskRecoveryQuery(taskId, items),
    onSuccess: (task) => {
      setExcluded([])
      queryClient.setQueryData(['canvas-cloud', 'task-record', taskId], task)
    },
    onError: async (failure, items) => {
      const response = (
        failure as { response?: { status?: number; data?: unknown } }
      ).response
      if (response?.status !== 409) return setError('failed')
      const { message } = (response.data ?? {}) as { message?: string }
      if (message === 'UPSTREAM_TASK_OF_ANOTHER_TASK') {
        return setError(items.length > 1 ? 'one-taken' : 'taken')
      }
      setError('changed')
      await queryClient.invalidateQueries({
        queryKey: ['canvas-cloud', 'task-record', taskId],
      })
    },
  })

  return {
    rows,
    results,
    chosen,
    queryId: latest?.id ?? null,
    /** The query as a whole ended without an answer. */
    failed: latest?.status === 'FAILED' && results.length > 0,
    waiting: request.isPending || latest?.status === 'PENDING',
    error,
    setId: (outputIndex: number, id: string) => {
      setEntered((current) => ({ ...current, [outputIndex]: id }))
      setError(null)
    },
    setChosen: (outputIndex: number, deliver: boolean) =>
      setExcluded((current) =>
        deliver
          ? current.filter((index) => index !== outputIndex)
          : [...current, outputIndex]
      ),
    query: () => {
      const items = rows.flatMap(({ outputIndex, id }) =>
        id.trim() ? [{ outputIndex, upstreamTaskId: id.trim() }] : []
      )
      if (items.length === 0) return setError('empty')
      setError(null)
      request.mutate(items)
    },
  }
}

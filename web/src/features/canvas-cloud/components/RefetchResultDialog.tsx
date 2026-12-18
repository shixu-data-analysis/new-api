/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Textarea } from '@/components/ui/textarea'

import { requestCanvasTaskOutputRefetch } from '../api'
import {
  RESULT_REQUEST_REASON_MAX_LENGTH,
  useResultRequestTarget,
} from '../result-request-target'
import type { CanvasAdminTaskRecordDetail } from '../types'
import { ResultRequestTargetField } from './ResultRequestTargetField'

/**
 * Asks Canvas Cloud to fetch again a result whose retrieval failed and whose points were released (OUTPUT-DOWNLOAD-RETRY-001).
 * Cloud only records the request: the executor that next claims the task asks the API provider once, stores a returned file
 * for the customer free of charge, or records why it could not. The result's execution and billing states stay as they were.
 */
export function RefetchResultDialog(props: {
  task: CanvasAdminTaskRecordDetail
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const choice = useResultRequestTarget(props.open, props.task.refetchTargets)
  const [reason, setReason] = useState('')
  const [conflict, setConflict] = useState(false)
  const [submitError, setSubmitError] = useState('')
  // Each opening starts afresh: no notice or chosen result is left over from an earlier opening.
  const changeOpen = (open: boolean) => {
    if (!open) {
      choice.setTarget(null)
      setReason('')
      setConflict(false)
      setSubmitError('')
    }
    props.onOpenChange(open)
  }
  const submit = useMutation({
    mutationFn: () =>
      requestCanvasTaskOutputRefetch(
        props.task.id,
        choice.target as number,
        reason.trim() ? { reason: reason.trim() } : {}
      ),
    onSuccess: async () => {
      changeOpen(false)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'task-record', props.task.id],
        }),
        queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'admin-task-logs'],
        }),
      ])
      toast.success(
        t('Refetch requested. The executor fetches the result shortly.')
      )
    },
    onError: async (error) => {
      const status = (error as { response?: { status?: number } }).response
        ?.status
      if (status === 409) {
        setSubmitError('')
        setConflict(true)
        await queryClient.invalidateQueries({
          queryKey: ['canvas-cloud', 'task-record', props.task.id],
        })
        return
      }
      setSubmitError(t('Unable to request the refetch'))
    },
  })
  return (
    <AlertDialog open={props.open} onOpenChange={changeOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Fetch result again')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              'The executor asks the API provider once for this result by its task ID. If the provider returns the file, it is stored and the customer can download it from the task records. The result stays failed and no points are deducted. If not, the reason is shown in the refetch records.'
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className='space-y-4'>
          {conflict ? (
            <p
              className='border-destructive/35 text-destructive rounded-md border p-3 text-sm'
              role='alert'
            >
              {t(
                'Task status changed and details were refreshed. Your input was kept and the request was not retried.'
              )}
            </p>
          ) : null}
          <ResultRequestTargetField
            id='refetch-result'
            state={choice}
            onChoose={choice.setTarget}
            outputCount={props.task.outputs.length}
            lostKey='Result {{position}} can no longer be fetched again. Choose a result.'
            noneKey='No result of this task can be fetched again now.'
            countKey='{{count}} results of this task can be fetched again. Request one at a time.'
          />
          <div className='space-y-1'>
            <label
              htmlFor='refetch-result-reason'
              className='text-sm font-medium'
            >
              {t('Reason (optional)')}
            </label>
            <Textarea
              id='refetch-result-reason'
              value={reason}
              maxLength={RESULT_REQUEST_REASON_MAX_LENGTH}
              aria-describedby='refetch-result-reason-help'
              placeholder={t(
                'Describe why the result is fetched again. Do not include secrets.'
              )}
              onChange={(event) => setReason(event.target.value)}
            />
            <div
              id='refetch-result-reason-help'
              className='text-muted-foreground flex justify-between text-xs'
            >
              <span className='ml-auto tabular-nums'>
                {reason.trim().length} / {RESULT_REQUEST_REASON_MAX_LENGTH}
              </span>
            </div>
          </div>
          {submitError ? (
            <p className='text-destructive text-sm' role='alert'>
              {submitError}
            </p>
          ) : null}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('Cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={submit.isPending || !choice.valid}
            onClick={(event) => {
              event.preventDefault()
              submit.mutate()
            }}
          >
            {t(submit.isPending ? 'Submitting…' : 'Fetch again')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

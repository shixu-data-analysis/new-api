/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import type { CanvasAdminTaskUpstreamTask } from './types'

/**
 * Whether a result confirmed failed was last submitted under this Provider task ID: the ID is then shown in red. Cloud gives
 * each ID the positions whose latest submission received it, so an ID a later submission replaced, with an ID or without
 * one, is not red.
 */
export function upstreamTaskFailed(
  upstreamTask: CanvasAdminTaskUpstreamTask,
  outputs: ReadonlyArray<{ outputIndex: number; executionStatus: string }>
): boolean {
  return outputs.some(
    (output) =>
      output.executionStatus === 'CONFIRMED_FAILED' &&
      upstreamTask.latestOutputIndices.includes(output.outputIndex)
  )
}

/**
 * The Provider task IDs a task shows: those of its submissions, or for a task recorded before its calls were kept its own
 * ID alone, with no result positions (never red).
 */
export function shownUpstreamTasks(task: {
  upstreamTasks: CanvasAdminTaskUpstreamTask[]
  upstreamTaskId: string | null
}): CanvasAdminTaskUpstreamTask[] {
  if (task.upstreamTasks.length > 0 || task.upstreamTaskId === null) {
    return task.upstreamTasks
  }
  return [
    {
      upstreamTaskId: task.upstreamTaskId,
      outputIndices: [],
      latestOutputIndices: [],
    },
  ]
}

/**
 * A long task ID, ours or the Provider's, kept to its start and end. Our own IDs begin with the time, so tasks submitted
 * within about a minute share their first eight characters and only the end tells them apart.
 */
export function shortTaskId(taskId: string): string {
  if (taskId.length <= 16) return taskId
  return `${taskId.slice(0, 8)}…${taskId.slice(-4)}`
}

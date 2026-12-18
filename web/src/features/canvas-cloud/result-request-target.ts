/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/
import { useEffect, useState } from 'react'

/** The longest reason of a manual result or a refetch; mirrors Cloud MANUAL_RESULT_REASON_MAX_LENGTH. */
export const RESULT_REQUEST_REASON_MAX_LENGTH = 500

/** A result an administrator may request a manual result or a refetch for, with the Provider task that covers it. */
export interface ResultRequestTarget {
  outputIndex: number
  upstreamTaskId: string | null
}

/**
 * The result an administrator's request is for. It is fixed when the dialog opens and never moves on its own: if the task
 * changes and it no longer qualifies, the administrator chooses again.
 */
export function useResultRequestTarget(
  open: boolean,
  targets: ResultRequestTarget[]
) {
  const eligible = targets.map((entry) => entry.outputIndex)
  const [target, setTarget] = useState<number | null>(null)
  const firstEligible = eligible[0] ?? null
  useEffect(() => {
    if (open && target === null && firstEligible !== null) {
      setTarget(firstEligible)
    }
  }, [open, target, firstEligible])
  const valid = target !== null && eligible.includes(target)
  return {
    target,
    setTarget,
    eligible,
    valid,
    lost: target !== null && !valid,
    upstreamTaskId: valid
      ? (targets.find((candidate) => candidate.outputIndex === target)
          ?.upstreamTaskId ?? null)
      : null,
  }
}

export type ResultRequestTargetState = ReturnType<typeof useResultRequestTarget>

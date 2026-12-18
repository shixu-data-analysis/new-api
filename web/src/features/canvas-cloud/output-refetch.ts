/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.
*/

/**
 * Translation keys of why Cloud could not fetch a result again (OUTPUT-DOWNLOAD-RETRY-001), for the reasons a refetch
 * records besides a download or storage failure, which keeps the output retrieval reason of taskErrorCategoryLabels.
 * PROVIDER_OUTPUT_MISSING is also a result error code; here it means the refetch query answer named no file for the
 * position, and only refetch audits and records record it as a reason.
 */
export const outputRefetchFailureReasons: Record<string, string> = {
  PROVIDER_QUERY_FAILED: 'The API provider could not be asked',
  PROVIDER_RESULT_NOT_READY: 'The API provider has no result for this task now',
  PROVIDER_REPORTED_FAILURE: 'The API provider reports that the task failed',
  PROVIDER_OUTPUT_MISSING: 'The API provider returned no file for this result',
  UPSTREAM_TASK_MISSING: 'This result has no API provider task ID.',
  REFETCH_PREPARATION_FAILED:
    "The query could not be made from the task's frozen settings or inputs, for example its input files expired",
}

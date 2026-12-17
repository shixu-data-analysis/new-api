/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it, vi } from 'vitest'

import { handleQueryCacheError } from '../query-cache-error'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

const failed = (status: number) =>
  new AxiosError('failed', String(status), undefined, undefined, {
    status,
    statusText: '',
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  })

describe('query cache errors', () => {
  it('takes a 500 to the error page', () => {
    const goToErrorPage = vi.fn()
    handleQueryCacheError(failed(500), { meta: undefined }, goToErrorPage)
    expect(goToErrorPage).toHaveBeenCalledOnce()
  })

  it('leaves the page for a query that handles its own errors, and for other statuses', () => {
    const goToErrorPage = vi.fn()
    handleQueryCacheError(
      failed(500),
      { meta: { handlesOwnErrors: true } },
      goToErrorPage
    )
    handleQueryCacheError(failed(503), { meta: undefined }, goToErrorPage)
    expect(goToErrorPage).not.toHaveBeenCalled()
  })
})

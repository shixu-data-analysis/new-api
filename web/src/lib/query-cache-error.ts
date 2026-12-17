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
import type { Query } from '@tanstack/react-query'
import { AxiosError } from 'axios'
import i18next from 'i18next'
import { toast } from 'sonner'

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      /** The component shows this read's failure itself, so a 500 neither toasts nor leaves the page. */
      handlesOwnErrors?: boolean
    }
  }
}

/** A 500 from a query takes the whole page to the error page, unless the query handles its own errors. */
export function handleQueryCacheError(
  error: Error,
  query: Pick<Query, 'meta'>,
  goToErrorPage: () => void
) {
  if (query.meta?.handlesOwnErrors) return
  if (!(error instanceof AxiosError) || error.response?.status !== 500) return
  toast.error(i18next.t('Internal Server Error!'))
  goToErrorPage()
}

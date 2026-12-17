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
import { useQuery } from '@tanstack/react-query'

import {
  getCanvasRechargePurchaseLink,
  getCanvasRechargePurchaseNotice,
  rechargePurchaseNoticeQueryKeys,
} from '../api'
import type {
  CanvasCustomerPointSummary,
  CanvasRechargeCodeRedemptionResult,
} from '../types'
import { RechargeCodeCard } from './RechargeCodeCard'

interface CustomerRechargeCodeCardProps {
  code: string
  onCodeChange: (value: string) => void
  onRedeem: () => void
  redeeming: boolean
  error?: string | null
  summary?: CanvasCustomerPointSummary
  redemption?: CanvasRechargeCodeRedemptionResult | null
  onViewLots: () => void
}

export function CustomerRechargeCodeCard(props: CustomerRechargeCodeCardProps) {
  // The link comes from New API and the notice from Cloud. The entry waits for the notice, so a click while it loads
  // cannot open the shop without asking; a notice that fails to load is no notice.
  const purchaseLink = useQuery({
    queryKey: ['canvas-cloud', 'recharge-purchase-link'],
    queryFn: getCanvasRechargePurchaseLink,
  })
  const purchaseNotice = useQuery({
    queryKey: rechargePurchaseNoticeQueryKeys.customer,
    queryFn: getCanvasRechargePurchaseNotice,
  })

  return (
    <RechargeCodeCard
      code={props.code}
      onCodeChange={props.onCodeChange}
      onRedeem={props.onRedeem}
      purchaseUrl={
        purchaseNotice.isPending ? null : (purchaseLink.data ?? null)
      }
      purchaseNotice={purchaseNotice.data ?? null}
      redeeming={props.redeeming}
      error={props.error}
      summary={props.summary}
      redemption={props.redemption}
      onViewLots={props.onViewLots}
    />
  )
}

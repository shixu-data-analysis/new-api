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

import { getCanvasRechargePurchase } from '../api'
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
  const purchase = useQuery({
    queryKey: ['canvas-cloud', 'recharge-purchase'],
    queryFn: getCanvasRechargePurchase,
  })

  return (
    <RechargeCodeCard
      code={props.code}
      onCodeChange={props.onCodeChange}
      onRedeem={props.onRedeem}
      purchaseUrl={purchase.data?.url ?? null}
      feeNotice={purchase.data?.feeNotice ?? null}
      redeeming={props.redeeming}
      error={props.error}
      summary={props.summary}
      redemption={props.redemption}
      onViewLots={props.onViewLots}
    />
  )
}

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
import { ExternalLink, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, buttonVariants } from '@/components/ui/button'
import { toIntlLocale } from '@/i18n/languages'
import { cn } from '@/lib/utils'

import type { CanvasRechargeTiers } from '../types'
import { RechargeContactDialog } from './RechargeContactDialog'

/**
 * 充值档位 above the recharge code field: 点此获取 opens the tier's purchase page in a new tab at once, 联系我们 shows the
 * contact. The service fee is named on each card, so no notice stands between the customer and the shop.
 */
export function RechargeTierGrid(props: { offer: CanvasRechargeTiers }) {
  const { t, i18n } = useTranslation()
  // The amount stays after closing, so the title does not change while the dialog fades out.
  const [contactAmount, setContactAmount] = useState('')
  const [contactOpen, setContactOpen] = useState(false)
  const numberFormat = new Intl.NumberFormat(toIntlLocale(i18n.language))
  const showFee = props.offer.serviceFeePercent !== '0'
  const { contact } = props.offer

  return (
    <>
      <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3'>
        {props.offer.tiers.map((tier) => {
          const amount = numberFormat.format(tier.amountYuan)
          return (
            <li
              key={tier.amountYuan}
              className='grid gap-3 rounded-2xl border p-3.5'
            >
              <div className='grid gap-0.5'>
                <p className='text-muted-foreground flex flex-wrap justify-between gap-x-2 text-xs'>
                  <span>
                    {tier.kind === 'PURCHASE'
                      ? t('Buy online')
                      : t('Contact support')}
                  </span>
                  {showFee ? (
                    <span>
                      {tier.kind === 'PURCHASE'
                        ? t('Service fee {{percent}}%', {
                            percent: props.offer.serviceFeePercent,
                          })
                        : t('No service fee')}
                    </span>
                  ) : null}
                </p>
                <p className='mt-1 flex items-baseline gap-0.5 tabular-nums'>
                  <span className='text-muted-foreground text-sm font-medium'>
                    ¥
                  </span>
                  <strong className='text-2xl leading-tight font-semibold'>
                    {amount}
                  </strong>
                </p>
                {tier.points === null ? null : (
                  <p className='text-muted-foreground text-xs tabular-nums'>
                    {t('{{points}} points', {
                      points: numberFormat.format(BigInt(tier.points)),
                    })}
                  </p>
                )}
              </div>
              {tier.kind === 'PURCHASE' && tier.purchaseUrl ? (
                <a
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'w-full'
                  )}
                  href={tier.purchaseUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  {t('Get it here')}
                  <ExternalLink aria-hidden='true' />
                </a>
              ) : (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='w-full'
                  aria-haspopup='dialog'
                  onClick={() => {
                    setContactAmount(amount)
                    setContactOpen(true)
                  }}
                >
                  {t('Contact us')}
                  <MessageCircle aria-hidden='true' />
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {/* Cloud refuses a 联系客服 tier without the contact, so the dialog always has one to show. */}
      {contact ? (
        <RechargeContactDialog
          amount={contactAmount}
          contact={contact}
          open={contactOpen}
          onOpenChange={setContactOpen}
        />
      ) : null}
    </>
  )
}

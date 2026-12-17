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
import { BadgePercent, Check, Copy, ExternalLink } from 'lucide-react'
import { type Ref, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button, buttonVariants } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import { copyText } from '../copy-text'
import type { CanvasRechargeFeeNotice } from '../types'

/**
 * Asked before the recharge code shop opens: a direct purchase carries the service fee, a large recharge can be ordered
 * fee-free by private message. Closing it (Esc, backdrop) leaves the shop closed.
 */
export function RechargeFeeNoticeDialog(props: {
  notice: CanvasRechargeFeeNotice
  purchaseUrl: string
  externalPurchase: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { notice } = props
  const primaryRef = useRef<HTMLElement>(null)
  const [copied, setCopied] = useState(false)
  const id = useId()
  const descriptionId = `${id}-description`
  const contactId = `${id}-contact`
  const newTab = { target: '_blank', rel: 'noopener noreferrer' }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        showCloseButton={false}
        initialFocus={primaryRef}
        // The number to copy is read out with the description, not only the button names.
        aria-describedby={
          notice.contactKind === 'text'
            ? `${descriptionId} ${contactId}`
            : descriptionId
        }
        className='sm:max-w-md'
      >
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <BadgePercent
              className='size-5 shrink-0 text-amber-700 dark:text-amber-400'
              aria-hidden='true'
            />
            {t('Direct purchases carry a {{percent}}% service fee', {
              percent: notice.serviceFeePercent,
            })}
          </DialogTitle>
          <DialogDescription id={descriptionId}>
            {t(
              'For a single recharge of ¥{{min}} or more, order from support by private message to skip the fee.',
              { min: notice.feeFreeMinYuan }
            )}
          </DialogDescription>
        </DialogHeader>
        {notice.contactKind === 'text' ? (
          <p
            id={contactId}
            className='bg-muted/50 flex items-baseline gap-2 rounded-lg border px-3 py-2.5 text-sm'
          >
            <span className='text-muted-foreground'>{notice.contactLabel}</span>
            <strong className='font-semibold tabular-nums select-all'>
              {notice.contact}
            </strong>
          </p>
        ) : null}
        <DialogFooter>
          <a
            className={buttonVariants({ variant: 'outline' })}
            href={props.purchaseUrl}
            {...(props.externalPurchase ? newTab : {})}
            onClick={() => props.onOpenChange(false)}
          >
            {t('Buy directly')}
          </a>
          {notice.contactKind === 'text' ? (
            <Button
              ref={primaryRef as Ref<HTMLButtonElement>}
              onClick={async () => {
                const done = await copyText(notice.contact, {
                  copied: t('Copied'),
                  failed: t('Failed to copy to clipboard'),
                })
                if (!done) return
                setCopied(true)
                window.setTimeout(() => setCopied(false), 1500)
              }}
            >
              {copied ? (
                <Check aria-hidden='true' />
              ) : (
                <Copy aria-hidden='true' />
              )}
              {t('Copy number')}
            </Button>
          ) : (
            <a
              ref={primaryRef as Ref<HTMLAnchorElement>}
              className={buttonVariants()}
              href={notice.contact}
              {...newTab}
            >
              <ExternalLink aria-hidden='true' />
              {t('Message support')}
            </a>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

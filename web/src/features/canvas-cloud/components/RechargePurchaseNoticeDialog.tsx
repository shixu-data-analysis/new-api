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
import { Check, Copy, ExternalLink, Info } from 'lucide-react'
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
import type { CanvasRechargePurchaseNotice } from '../types'

/**
 * 购买提示, asked before the recharge code shop opens. The title, body and contact are written in the admin and shown as
 * written; only 直接购买 opens the shop, and closing it (Esc, backdrop, 取消) leaves the shop closed.
 */
export function RechargePurchaseNoticeDialog(props: {
  notice: CanvasRechargePurchaseNotice
  purchaseUrl: string
  externalPurchase: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { contact } = props.notice
  // The safe answer takes focus, so Enter never buys by accident: the contact action, else 取消.
  const safeActionRef = useRef<HTMLElement>(null)
  const [copied, setCopied] = useState(false)
  const id = useId()
  const descriptionId = `${id}-description`
  const contactId = `${id}-contact`
  const newTab = { target: '_blank', rel: 'noopener noreferrer' }

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        // With a contact there is no 取消, so the corner button is the way out for those without Esc.
        showCloseButton={Boolean(contact)}
        initialFocus={safeActionRef}
        className='sm:max-w-md'
        // The number to copy is read out with the body, not only the button names.
        aria-describedby={
          contact?.kind === 'text'
            ? `${descriptionId} ${contactId}`
            : descriptionId
        }
      >
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <Info
              className='size-5 shrink-0 text-amber-700 dark:text-amber-400'
              aria-hidden='true'
            />
            {props.notice.title}
          </DialogTitle>
          <DialogDescription id={descriptionId} className='whitespace-pre-line'>
            {props.notice.body}
          </DialogDescription>
        </DialogHeader>
        {contact?.kind === 'text' ? (
          <p
            id={contactId}
            className='bg-muted/50 flex items-baseline gap-2 rounded-lg border px-3 py-2.5 text-sm'
          >
            <span className='text-muted-foreground'>{contact.label}</span>
            <strong className='font-semibold break-all tabular-nums select-all'>
              {contact.value}
            </strong>
          </p>
        ) : null}
        <DialogFooter>
          {contact ? null : (
            <Button
              ref={safeActionRef as Ref<HTMLButtonElement>}
              variant='outline'
              onClick={() => props.onOpenChange(false)}
            >
              {t('Cancel')}
            </Button>
          )}
          <a
            className={buttonVariants({
              variant: contact ? 'outline' : 'default',
            })}
            href={props.purchaseUrl}
            {...(props.externalPurchase ? newTab : {})}
            onClick={() => props.onOpenChange(false)}
          >
            {t('Buy directly')}
          </a>
          {contact?.kind === 'text' ? (
            <Button
              ref={safeActionRef as Ref<HTMLButtonElement>}
              onClick={async () => {
                const done = await copyText(contact.value, {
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
              {t('Copy')}
            </Button>
          ) : null}
          {contact?.kind === 'link' ? (
            <a
              ref={safeActionRef as Ref<HTMLAnchorElement>}
              className={buttonVariants()}
              href={contact.value}
              {...newTab}
            >
              <ExternalLink aria-hidden='true' />
              {t('Open {{label}}', {
                label: contact.label,
                interpolation: { escapeValue: false },
              })}
            </a>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

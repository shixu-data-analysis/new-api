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
import { Check, Copy, ExternalLink } from 'lucide-react'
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
import type { CanvasRechargeContact } from '../types'

/**
 * 联系客服 for a tier sold by message: shows the contact written in the admin. A number or text is copied; an https link
 * opens in a new tab. The contact action takes focus, so Enter does what the customer came for.
 */
export function RechargeContactDialog(props: {
  amount: string
  contact: CanvasRechargeContact
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const { contact } = props
  const actionRef = useRef<HTMLElement>(null)
  const [copied, setCopied] = useState(false)
  const id = useId()
  const descriptionId = `${id}-description`
  const contactId = `${id}-contact`

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent
        showCloseButton={false}
        initialFocus={actionRef}
        className='sm:max-w-md'
        // The number to copy is read out with the text, not only the button names.
        aria-describedby={
          contact.kind === 'text'
            ? `${descriptionId} ${contactId}`
            : descriptionId
        }
      >
        <DialogHeader>
          <DialogTitle>
            {t('Contact support to buy ¥{{amount}}', {
              amount: props.amount,
              interpolation: { escapeValue: false },
            })}
          </DialogTitle>
          <DialogDescription id={descriptionId}>
            {t('Message support to order and say which amount you want.')}
          </DialogDescription>
        </DialogHeader>
        {contact.kind === 'text' ? (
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
          <Button variant='outline' onClick={() => props.onOpenChange(false)}>
            {t('Close')}
          </Button>
          {contact.kind === 'text' ? (
            <Button
              ref={actionRef as Ref<HTMLButtonElement>}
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
          ) : (
            <a
              ref={actionRef as Ref<HTMLAnchorElement>}
              className={buttonVariants()}
              href={contact.value}
              target='_blank'
              rel='noopener noreferrer'
            >
              <ExternalLink aria-hidden='true' />
              {t('Open {{label}}', {
                label: contact.label,
                interpolation: { escapeValue: false },
              })}
            </a>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

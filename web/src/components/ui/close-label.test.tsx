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
import { render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import zh from '@/i18n/locales/zh.json'

// The close buttons speak the interface language, also to a screen reader.
describe('dialog and sheet close buttons', () => {
  beforeAll(() => {
    i18next.addResourceBundle('zh', 'translation', {
      Close: (zh.translation as Record<string, string>).Close,
    })
  })
  afterEach(() => i18next.changeLanguage('en'))

  it('names the corner and footer close buttons in the interface language', async () => {
    await i18next.changeLanguage('zh')
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>提示</DialogTitle>
          <DialogFooter showCloseButton />
        </DialogContent>
      </Dialog>
    )

    expect(screen.getAllByRole('button', { name: '关闭' })).toHaveLength(2)
    expect(
      screen.queryByRole('button', { name: 'Close' })
    ).not.toBeInTheDocument()
  })

  it('names the sheet close button in the interface language', async () => {
    await i18next.changeLanguage('zh')
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>提示</SheetTitle>
        </SheetContent>
      </Sheet>
    )

    expect(screen.getByRole('button', { name: '关闭' })).toBeInTheDocument()
  })
})

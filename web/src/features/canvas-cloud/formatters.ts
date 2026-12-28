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
import { toIntlLocale } from '@/i18n/languages'
export function formatMoneyMinor(value: string, currency: string): string {
  const minor = BigInt(value)
  const absolute = minor < 0n ? -minor : minor
  const grouped = (absolute / 100n)
    .toString()
    .replaceAll(/\B(?=(\d{3})+(?!\d))/g, ',')
  const amount = `${grouped}.${(absolute % 100n).toString().padStart(2, '0')}`
  return `${minor < 0n ? '-' : ''}${currency} ${amount}`
}

export function formatCanvasDateTime(
  value: string | null,
  fallback = '—'
): string {
  return value ? new Date(value).toLocaleString() : fallback
}

/** Planned or end times that are set to the minute. */
export function formatCanvasDateTimeMinutes(
  value: string | null,
  fallback = '—'
): string {
  return value
    ? new Date(value).toLocaleString(undefined, {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : fallback
}

/** A percentage's number in the language's own notation, with at most one decimal; the text around it adds the sign. */
export function formatPercentNumber(percent: number, language: string): string {
  return new Intl.NumberFormat(toIntlLocale(language), {
    maximumFractionDigits: 1,
  }).format(percent)
}

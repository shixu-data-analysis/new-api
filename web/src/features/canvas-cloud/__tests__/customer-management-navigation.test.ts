/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { describe, expect, it } from 'vitest'

import {
  customerChangeSearch,
  customerDetailTabOf,
  customersTabOf,
  showsCustomerDetails,
} from '../customer-management-navigation'

describe('showsCustomerDetails', () => {
  it('titles the page 客户详情 only on the customer list with a customer', () => {
    expect(showsCustomerDetails({ customerId: 'c1' })).toBe(true)
    expect(
      showsCustomerDetails({ customerId: 'c1', tab: 'agent-statistics' })
    ).toBe(true)
    expect(showsCustomerDetails({ customerId: 'c1', tab: 'support' })).toBe(
      false
    )
    expect(showsCustomerDetails({ customerId: 'c1', tab: 'mails' })).toBe(false)
    expect(showsCustomerDetails({})).toBe(false)
  })
})

describe('customersTabOf', () => {
  it('reads 客服会话, 客户邮件 and 内容拦截; anything else is the customer list', () => {
    expect(customersTabOf('support')).toBe('support')
    expect(customersTabOf('mails')).toBe('mails')
    expect(customersTabOf('guard')).toBe('guard')
    expect(customersTabOf('agent-statistics')).toBeUndefined()
    expect(customersTabOf(undefined)).toBeUndefined()
  })
})

describe('customerDetailTabOf', () => {
  it('opens agent statistics for the referring agent link', () => {
    expect(customerDetailTabOf('agent-statistics')).toBe('agent-statistics')
  })

  it("ignores another section's tab and a missing tab", () => {
    expect(customerDetailTabOf('support')).toBeUndefined()
    expect(customerDetailTabOf(undefined)).toBeUndefined()
  })
})

describe('customerChangeSearch', () => {
  it('drops the agent statistics tab when the administrator returns to the list', () => {
    expect(
      customerChangeSearch(
        { customerId: 'agent-customer', tab: 'agent-statistics' },
        undefined
      )
    ).toEqual({
      customerId: undefined,
      orderId: undefined,
      pointLotId: undefined,
      orderNumber: undefined,
      tab: undefined,
    })
  })

  it("drops the previous customer's order and lot links when another customer opens", () => {
    expect(
      customerChangeSearch(
        { customerId: 'first', orderId: 'order-1', pointLotId: 'lot-1' },
        'second'
      )
    ).toMatchObject({
      customerId: 'second',
      orderId: undefined,
      pointLotId: undefined,
    })
  })

  it('keeps a tab that is not a customer detail tab', () => {
    expect(customerChangeSearch({ tab: 'support' }, 'second').tab).toBe(
      'support'
    )
  })
})

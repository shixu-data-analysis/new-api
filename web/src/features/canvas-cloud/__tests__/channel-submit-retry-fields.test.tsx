import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { blankChannelDraft, type ChannelDraft } from '../catalog-channel-draft'
import { ChannelSubmitRetryFields } from '../components/catalog-edit/ChannelSubmitRetryFields'

let latest: ChannelDraft
function Harness(props: { refusalCodePath?: string; error?: string }) {
  const [draft, setDraft] = useState(() => ({
    ...blankChannelDraft('video.generate'),
    refusalCodePath: props.refusalCodePath ?? '',
  }))
  latest = draft
  return (
    <ChannelSubmitRetryFields
      draft={draft}
      set={(next) => setDraft((current) => ({ ...current, ...next }))}
      errorOf={(path) =>
        path === 'retryDelaySeconds' ? props.error : undefined
      }
    />
  )
}

describe('the retry of a refused submission', () => {
  it('shows the retry settings only once a retry count is chosen', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(
      screen.queryByLabelText('Wait before each retry (seconds)')
    ).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Retry count'), '2')
    expect(
      screen.getByLabelText('Wait before each retry (seconds)')
    ).toHaveValue('5')
    expect(screen.getByLabelText('HTTP statuses to retry')).toBeVisible()
    expect(latest.retryTimes).toBe('2')
  })

  it('offers refusal codes only with a refusal code path, and hides the list for any code', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<Harness />)
    await user.selectOptions(screen.getByLabelText('Retry count'), '1')
    expect(
      screen.queryByRole('switch', { name: 'Retry any refusal code' })
    ).not.toBeInTheDocument()
    unmount()
    render(<Harness refusalCodePath='code' />)
    await user.selectOptions(screen.getByLabelText('Retry count'), '1')
    expect(screen.getByLabelText('Codes to retry')).toBeVisible()
    await user.click(
      screen.getByRole('switch', { name: 'Retry any refusal code' })
    )
    expect(screen.queryByLabelText('Codes to retry')).not.toBeInTheDocument()
    expect(latest.retryAnyCode).toBe(true)
  })

  it('marks the field the check reports as invalid', async () => {
    const user = userEvent.setup()
    render(<Harness error='Enter 1 to 60 seconds' />)
    await user.selectOptions(screen.getByLabelText('Retry count'), '1')
    expect(
      screen.getByLabelText('Wait before each retry (seconds)')
    ).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Enter 1 to 60 seconds')).toBeVisible()
  })
})

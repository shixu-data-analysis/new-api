import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { type ParamRule, rulesWithoutLengths } from '../../catalog-edit-logic'
import { ParamRulesField } from '../catalog-edit/ParamRulesField'

function field(rules: ParamRule[], onChange = vi.fn()) {
  render(
    <ParamRulesField
      rules={rules}
      qualities={['720P', '1080P']}
      ratioChoices={['16:9', '9:16']}
      range={{ min: 5, max: 15, step: 1 }}
      durationChoices={[]}
      onChange={onChange}
    />
  )
  return onChange
}

describe('Catalog rules by mode or resolution', () => {
  it('adds a rule and names its mode and its aspect ratios', () => {
    const added = field([])
    fireEvent.click(screen.getByRole('button', { name: 'Add a rule' }))
    expect(added).toHaveBeenLastCalledWith([{ when: {}, set: {} }])

    const changed = field([{ when: {}, set: {} }])
    const rule = screen.getByRole('group', { name: 'Rule 1' })
    fireEvent.click(
      within(within(rule).getByRole('group', { name: 'For modes' })).getByRole(
        'button',
        { name: 'Image to video' }
      )
    )
    expect(changed).toHaveBeenLastCalledWith([
      { when: { mode: ['image-to-video'] }, set: {} },
    ])
    fireEvent.click(within(rule).getByRole('button', { name: 'Adaptive' }))
    expect(changed).toHaveBeenLastCalledWith([
      { when: {}, set: { aspectRatios: ['adaptive'] } },
    ])
  })

  it('writes only the length bounds it changes, and drops an emptied one', () => {
    const changed = field([
      { when: { quality: ['720P'] }, set: { durationRange: { max: 12 } } },
    ])
    const longest = screen.getByRole('spinbutton', {
      name: 'Longest (seconds)',
    })
    expect(longest).toHaveValue(12)
    expect(
      screen.getByRole('spinbutton', { name: 'Shortest (seconds)' })
    ).toHaveAttribute('placeholder', 'Keep 5')
    fireEvent.change(longest, { target: { value: '' } })
    expect(changed).toHaveBeenLastCalledWith([
      { when: { quality: ['720P'] }, set: {} },
    ])
  })

  it('shows a rule value the model no longer offers, so it can be taken out', () => {
    const changed = field([
      {
        when: { mode: ['image-to-video'] },
        set: { aspectRatios: ['1:1'], durations: [10] },
      },
    ])
    const rule = screen.getByRole('group', { name: 'Rule 1' })
    fireEvent.click(within(rule).getByRole('button', { name: '1:1' }))
    expect(changed).toHaveBeenLastCalledWith([
      { when: { mode: ['image-to-video'] }, set: { durations: [10] } },
    ])
    fireEvent.click(within(rule).getByRole('button', { name: '10 s' }))
    expect(changed).toHaveBeenLastCalledWith([
      { when: { mode: ['image-to-video'] }, set: { aspectRatios: ['1:1'] } },
    ])
  })

  it('keeps the aspect ratios of the rules when lengths change shape', () => {
    expect(
      rulesWithoutLengths([
        {
          when: { mode: ['image-to-video'] },
          set: { aspectRatios: ['adaptive'], durationRange: { max: 10 } },
        },
        { when: { quality: ['720P'] }, set: { durations: [5] } },
      ])
    ).toEqual([
      {
        when: { mode: ['image-to-video'] },
        set: { aspectRatios: ['adaptive'] },
      },
    ])
    expect(rulesWithoutLengths(undefined)).toBeUndefined()
  })
})

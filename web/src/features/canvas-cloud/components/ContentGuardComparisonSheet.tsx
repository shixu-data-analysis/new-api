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
import { Fragment, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  sideDrawerContentClassName,
  sideDrawerFormClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import {
  contentGuardQueryKeys,
  getContentGuardComparison,
  type ContentGuardBlock,
  type ContentGuardComparison,
  type ContentGuardComparedTask,
} from '../content-guard-api'
import { formatCanvasDateTimeMinutes, formatPercentNumber } from '../formatters'
import { diffPrompts, type PromptDiff } from '../prompt-diff'
import { shortTaskId } from '../task-upstream-tasks'

// Characters with nothing to see: line breaks, other controls, and format characters such as a zero-width space. Not the
// tab, which has a width, nor the joiners and tags that belong to the character before them, as in a joined
// emoji; at the start or after a control they stand alone and count.
const INVISIBLE =
  /((?!\t|\p{Join_Control}|[\u{E0020}-\u{E007F}])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]|(?<=^|[\p{Cc}\p{Zl}\p{Zp}\u200B\uFEFF])[\p{Join_Control}\u{E0020}-\u{E007F}])/u

const invisibleSign = (character: string) =>
  character === '\n'
    ? '↵'
    : `U+${character.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}`

/** A marked text with a sign at each invisible character, which alone would leave a difference nobody can find. */
function MarkedText(props: { text: string }) {
  return props.text.split(INVISIBLE).map((part, index) => (
    // The parts of one text never reorder; every second one is an invisible character.
    // oxlint-disable-next-line react/no-array-index-key
    <Fragment key={index}>
      {index % 2 === 1 ? (
        <span aria-hidden='true' className='select-none'>
          {invisibleSign(part)}
        </span>
      ) : null}
      {part}
    </Fragment>
  ))
}

/** One of the two texts in full, with what only it has marked. */
function PromptText(props: {
  title: string
  submittedAt: string
  diff: PromptDiff
  side: 'removed' | 'added'
}) {
  const { side } = props
  const hidden = side === 'removed' ? 'added' : 'removed'
  // Each segment with where it starts in this text, which tells equal ones apart.
  const segments: Array<{ start: number; text: string; same: boolean }> = []
  let start = 0
  for (const segment of props.diff.segments) {
    if (segment.kind === hidden) continue
    segments.push({ start, text: segment.text, same: segment.kind === 'same' })
    start += segment.text.length
  }
  return (
    <section className='min-w-0 space-y-2'>
      <div>
        <h3 className='font-medium'>{props.title}</h3>
        <p className='text-muted-foreground text-xs tabular-nums'>
          {formatCanvasDateTimeMinutes(props.submittedAt)}
        </p>
      </div>
      <div
        role='region'
        aria-label={props.title}
        // No scroll area of its own: the drawer scrolls, so the two texts stay level.
        className='bg-muted rounded-md p-3 text-sm leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap'
      >
        {segments.map((segment) => {
          if (segment.same) return segment.text
          return side === 'removed' ? (
            <del
              key={segment.start}
              className='bg-destructive/15 text-destructive rounded-sm'
            >
              <MarkedText text={segment.text} />
            </del>
          ) : (
            <ins
              key={segment.start}
              className='rounded-sm bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            >
              <MarkedText text={segment.text} />
            </ins>
          )
        })}
        {segments.length === 0 ? '—' : null}
      </div>
    </section>
  )
}

function ComparedTask(props: {
  task: ContentGuardComparedTask
  submission: ContentGuardComparison
  blockedAt: string
}) {
  const { t, i18n } = useTranslation()
  const { task, submission } = props
  const diff = useMemo(
    () => diffPrompts(task.text, submission.text),
    [task.text, submission.text]
  )
  const media =
    submission.inputAssetCount > 0
      ? t('The same reference media')
      : t('No reference media')
  return (
    <div className='space-y-4'>
      <div className='space-y-1 text-sm'>
        <p>
          {t('Text similarity {{percent}}%', {
            percent: formatPercentNumber(task.similarityPercent, i18n.language),
          })}{' '}
          ·{' '}
          {diff.changes === 0
            ? t('Identical text')
            : t('Differences in the text: {{count}}', {
                count: diff.changes,
              })}{' '}
          · {media}
        </p>
        {diff.changes > 0 ? (
          <p className='text-muted-foreground text-xs'>
            {t(
              'Only the differences are marked. Spaces, punctuation, symbols and letter case do not count towards the similarity.'
            )}
          </p>
        ) : null}
      </div>
      <div className='grid gap-4 md:grid-cols-2'>
        <PromptText
          title={t('Rejected task {{id}}', { id: shortTaskId(task.id) })}
          submittedAt={task.submittedAt}
          diff={diff}
          side='removed'
        />
        <PromptText
          title={t('This submission')}
          submittedAt={props.blockedAt}
          diff={diff}
          side='added'
        />
      </div>
    </div>
  )
}

function Comparison(props: { block: ContentGuardBlock }) {
  const { t, i18n } = useTranslation()
  const { block } = props
  const query = useQuery({
    queryKey: contentGuardQueryKeys.comparison(block.id),
    queryFn: ({ signal }) => getContentGuardComparison(block.id, signal),
    // A recorded block never changes.
    staleTime: Infinity,
  })
  if (query.isPending) return <p role='status'>{t('Loading...')}</p>
  if (query.isError) {
    return (
      <div className='space-y-3' role='alert'>
        <p>{t('Unable to load. Please try again.')}</p>
        <Button
          type='button'
          variant='outline'
          onClick={() => void query.refetch()}
        >
          {t('Retry')}
        </Button>
      </div>
    )
  }
  const submission = query.data
  if (!submission) return <p>{t('Not recorded')}</p>
  return (
    <Tabs defaultValue={submission.rejectedTasks[0]?.id}>
      <div className='overflow-x-auto overflow-y-hidden'>
        <TabsList aria-label={t('Compared with')}>
          {submission.rejectedTasks.map((task) => (
            <TabsTrigger key={task.id} value={task.id}>
              <span className='tabular-nums'>
                {shortTaskId(task.id)} ·{' '}
                {t('{{percent}}%', {
                  percent: formatPercentNumber(
                    task.similarityPercent,
                    i18n.language
                  ),
                })}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {submission.rejectedTasks.map((task) => (
        <TabsContent key={task.id} value={task.id}>
          <ComparedTask
            task={task}
            submission={submission}
            blockedAt={block.blockedAt}
          />
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** CONTENT-GUARD-002: a refused submission beside each rejected task it was found alike to, the differences marked. */
export function ContentGuardComparisonSheet(props: {
  block?: ContentGuardBlock
  onClose: () => void
}) {
  const { t } = useTranslation()
  const { block } = props
  return (
    <Sheet
      open={Boolean(block)}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
    >
      <SheetContent
        className={sideDrawerContentClassName('max-w-none sm:!max-w-[1200px]')}
      >
        <SheetHeader className={sideDrawerHeaderClassName()}>
          <SheetTitle>{t('Submission comparison')}</SheetTitle>
          <SheetDescription>
            {block
              ? `${block.customer.username ?? t('Customer')} · ${block.modelDisplayName}`
              : null}
          </SheetDescription>
        </SheetHeader>
        <div className={sideDrawerFormClassName()}>
          {block ? <Comparison key={block.id} block={block} /> : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}

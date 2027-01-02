import { COURSE_CATEGORIES, formatSgd, parseSgdToCents, quote } from '@elevate/core'
import {
  Button,
  Card,
  DescriptionList,
  Input,
  NativeSelect,
  RichTextEditor,
  Textarea,
  WithAside,
} from '@elevate/web-ui'
import { CircleAlert, ImageIcon, Upload } from 'lucide-react'
import { uploadInlineImage } from '../lib/courses'
import { type DetailsFields, detailsChanges, detailsOf } from '../lib/details-changes'
import { COVER, useEditor, useUpload } from '../lib/editor'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useTextFlush, useUnsaved } from '../lib/use-edit-session'
import { useFocusWhen } from '../lib/use-focus'
import { DropZone, pickFiles } from './add-item'
import { UploadBar } from './lesson-outline'
import { TYPING_MS } from './lesson-page'
import { PreviewCard } from './preview-card'

/** The course's own details and price beside its card, as typed. Everything saves by itself. */
export function DetailsForm() {
  const { course, locked, actions, place } = useEditor()
  const { track } = useSaveTracker()
  const { profileId, profile, can } = useCurrentProfile()
  // Price has its own permission: staff can fix a course's details but not what it costs.
  const canSetPrice = can('course.setPrice')
  const form = useUnsaved<DetailsFields>('details', () => detailsOf(course), {
    label: 'Details',
    ms: TYPING_MS,
    save: (fields) => {
      const saved = actions.current()
      if (!saved) return { request: null, complete: true }
      const { patch, priceCents: cents, invalid } = detailsChanges(saved, fields)
      // The price goes to its own route, and only when it changed.
      const newPrice = canSetPrice ? cents : null
      const changed = newPrice !== null || Object.keys(patch).length > 0
      return {
        request: changed ? track(actions.saveDetails(patch, newPrice)) : null,
        complete: !invalid,
      }
    },
  })
  const { title, summary, category, price, description } = form.value
  const change = (patch: Partial<DetailsFields>) => form.set((now) => ({ ...now, ...patch }))
  const flushDescription = useTextFlush('Description')
  const ledTo = (field: string) => place.at === field && !locked
  const titleRef = useFocusWhen(ledTo('title'))
  const categoryRef = useFocusWhen(ledTo('category'))
  const summaryRef = useFocusWhen(ledTo('summary'))
  const descriptionRef = useFocusWhen(ledTo('description'))
  const priceRef = useFocusWhen(ledTo('price'))

  const priceCents = parseSgdToCents(price)
  const split =
    priceCents !== null && priceCents > 0
      ? quote({
          listPriceCents: priceCents,
          commissionBps: profile?.commissionBps ?? 1500,
          stripeFeeBps: 340,
          stripeFixedCents: 50,
        })
      : null
  const published = course.changes?.price?.from

  return (
    <WithAside
      aside={
        <>
          <section className="space-y-2">
            <h2 className="text-small-strong text-ink-secondary">
              How it looks on your course site
            </h2>
            <Card padded={false} className="overflow-hidden">
              {course.thumbnail?.url ? (
                <img
                  src={course.thumbnail.url}
                  alt=""
                  className="aspect-[4/3] w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-surface-muted text-small text-ink-tertiary">
                  <ImageIcon className="size-6" aria-hidden /> No cover yet
                </div>
              )}
              <div className="space-y-1.5 p-4">
                <p className="break-words text-body-strong text-ink">{title.trim() || 'Title'}</p>
                <p className="break-words text-small text-ink-secondary">
                  {summary.trim() || 'Your summary shows here.'}
                </p>
                <p className="pt-1 text-body-strong text-ink">
                  {priceCents === null ? '' : formatSgd(priceCents, { showFree: true })}
                </p>
              </div>
            </Card>
          </section>
          <Card
            as="section"
            className="divide-y divide-border [&>*]:py-4 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0"
          >
            <CoverImage />
            <PreviewCard course={course} locked={locked} />
          </Card>
        </>
      }
    >
      <Card as="section" className="space-y-5">
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div ref={titleRef}>
            <Input
              label="Title"
              value={title}
              disabled={locked}
              maxLength={120}
              error={title.trim().length < 3 ? 'At least 3 characters' : undefined}
              onChange={(e) => change({ title: e.target.value })}
            />
          </div>
          <div ref={categoryRef}>
            <NativeSelect
              label="Category"
              value={category}
              disabled={locked}
              onChange={(e) => change({ category: e.target.value })}
            >
              {COURSE_CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div ref={summaryRef}>
          <Textarea
            label="Summary"
            hint={`${summary.length} of 400 · shown on the course card`}
            rows={2}
            maxLength={400}
            value={summary}
            disabled={locked}
            onChange={(e) => change({ summary: e.target.value })}
          />
        </div>
        <div ref={descriptionRef}>
          <p className="mb-1.5 text-small-strong text-ink-secondary">Description</p>
          <RichTextEditor
            value={description}
            disabled={locked}
            placeholder="Who is this for, what will they make or learn, what do they need?"
            onChange={(doc) => change({ description: doc })}
            flushRef={flushDescription}
            onPickImage={() => uploadInlineImage(profileId)}
            minHeight={220}
          />
        </div>
      </Card>
      <Card
        as="section"
        className="grid grid-cols-1 items-start gap-6 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]"
      >
        <div ref={priceRef}>
          <Input
            label="Price (S$)"
            inputMode="decimal"
            value={price}
            disabled={locked || !canSetPrice}
            hint={
              !locked && !canSetPrice
                ? 'Only an admin of this course, a superadmin or the owner can change the price.'
                : published !== undefined
                  ? `${formatSgd(published, { showFree: true })} until you publish`
                  : '0 makes the course free.'
            }
            error={priceCents === null ? 'Enter a valid amount' : undefined}
            onChange={(e) => change({ price: e.target.value })}
          />
        </div>
        {split ? (
          <DescriptionList
            items={[
              { label: 'Learner pays', value: formatSgd(split.amountCents) },
              {
                label: 'Stripe fee, estimated',
                value: `−${formatSgd(split.stripeFeeEstimateCents)}`,
              },
              { label: 'Elevate commission', value: `−${formatSgd(split.commissionCents)}` },
              {
                label: 'You receive',
                value: (
                  <strong className="font-semibold text-ink">
                    {formatSgd(split.teacherNetCents)}
                  </strong>
                ),
              },
            ]}
          />
        ) : priceCents === 0 ? (
          <p className="text-small text-ink-tertiary md:pt-8">
            Free course: learners enrol without paying.
          </p>
        ) : null}
      </Card>
    </WithAside>
  )
}

function CoverImage() {
  const { course, locked, actions, place, uploads } = useEditor()
  const { track } = useSaveTracker()
  const upload = useUpload(COVER)
  const ref = useFocusWhen(place.at === 'cover' && !locked)
  const use = ([file]: File[]) => {
    if (!file) return
    uploads.add({
      target: COVER,
      kind: 'image',
      file,
      attach: async (asset) => {
        await track(actions.updateCourse({ thumbnailMediaId: asset.id }))
        return true
      },
    })
  }
  const sending = upload?.state === 'uploading' || upload?.state === 'waiting'
  return (
    <DropZone onFiles={locked ? undefined : use}>
      <div ref={ref} className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-small-strong text-ink">Cover image</h3>
          <p className="break-words text-note text-ink-secondary">
            {sending
              ? `Uploading ${upload.filename}, ${upload.percent}%`
              : (course.thumbnail?.filename ?? 'JPG, PNG or WebP. 4:3 works best.')}
          </p>
          {sending ? <UploadBar percent={upload.percent} className="mt-1" /> : null}
          {upload?.state === 'failed' ? (
            <p role="alert" className="mt-1 flex items-start gap-1 text-note text-danger">
              <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> “{upload.filename}”
              was not uploaded. {upload.message}
            </p>
          ) : null}
        </div>
        {locked ? null : (
          <Button
            variant="secondary"
            size="sm"
            icon={Upload}
            disabled={sending}
            onClick={() => pickFiles('image', use)}
          >
            {course.thumbnail ? 'Replace' : 'Choose'}
          </Button>
        )}
      </div>
    </DropZone>
  )
}

import {
  COURSE_PREVIEW,
  type CoursePreviewState,
  type CourseView,
  formatPreviewStart,
  type UpdateCourse,
} from '@elevate/core'
import { Button, Card, CardHeader, NativeSelect } from '@elevate/web-ui'
import { useState } from 'react'
import { useCourseActions } from '../lib/courses'
import { useCurrentProfile } from '../lib/profile'
import { useSaveTracker } from '../lib/save-tracker'
import { useUnsaved } from '../lib/use-edit-session'

/** The state's sentence. `pending`, which only a live course can be, adds "Make clip". */
const STATE_SENTENCE: Record<CoursePreviewState, string> = {
  off: 'No preview is shown.',
  no_video: 'Add a video to a lesson to get a preview.',
  not_live:
    'The clip is made when the course goes on sale with it, if its video has a clip change left.',
  paused: 'Elevate has previews switched off.',
  limit:
    "This video has no clip changes left, so its clip can't be made or changed. Choose another video, or turn the preview off.",
  pending: 'The clip is not up to date.',
  ready: 'This is what visitors see.',
}

type Video = CourseView['preview']['videos'][number]

/** The last allowed start of `video` that is not above `saved`, as a select value. */
function startOption(saved: number | null, video: Video | undefined): string {
  if (saved === null || !video) return ''
  let best: number | null = null
  for (const s of video.starts) if (s <= saved) best = s
  return best === null ? '' : String(best)
}

type Choice = { enabled: boolean; mediaId: string; start: string }

/**
 * The saved choice as the card shows it. One whose video has left the course starts on "Default",
 * with the start emptied too: it was chosen for the removed video. That is not a change.
 */
function choiceOf(preview: CourseView['preview']): Choice & { stale: boolean } {
  const { enabled, videos } = preview
  const video = videos.find((v) => v.mediaId === preview.mediaId)
  if (preview.mediaId !== null && !video) return { enabled, mediaId: '', start: '', stale: true }
  return {
    enabled,
    mediaId: preview.mediaId ?? '',
    start: startOption(preview.startSeconds, video ?? videos[0]),
    stale: false,
  }
}

/** Turning it off saves only the switch, so a video or start picked before does not count. */
const choiceDiffers = (now: Choice, saved: Choice) =>
  now.enabled !== saved.enabled ||
  (now.enabled && (now.mediaId !== saved.mediaId || now.start !== saved.start))

const patchOf = ({ enabled, mediaId, start }: Choice): UpdateCourse =>
  enabled
    ? {
        previewEnabled: true,
        previewMediaId: mediaId || null,
        previewStartSeconds: start === '' ? null : Number(start),
      }
    : { previewEnabled: false }

function changesLeftLine(changesLeft: number): string {
  if (changesLeft === 0)
    return "This video has no clip changes left. If you turn the preview off, this video can't be used for a clip again."
  if (changesLeft === 1) return 'This video has 1 clip change left.'
  return `This video has ${changesLeft} clip changes left.`
}

/**
 * The hover preview's control on the Details tab: whether the course card plays a clip, from which
 * video and second. It saves through the course-details route on its own button. What the API
 * resolved and the state come from the course view; the card does not apply the rule itself. On a live
 * course the choice is locked, and a clip that Mux failed to make can be asked for again.
 */
export function PreviewCard({ course, locked }: { course: CourseView; locked: boolean }) {
  const actions = useCourseActions(course.id)
  const { track } = useSaveTracker()
  const { can } = useCurrentProfile()
  const { preview } = course
  const { videos } = preview
  const videoOf = (mediaId: string) => videos.find((v) => v.mediaId === mediaId)

  const { stale, ...saved } = choiceOf(preview)
  const choice = useUnsaved<Choice>('preview', () => saved, {
    label: 'Hover preview',
    save: (now) => {
      const course = actions.current()
      return {
        request:
          course && choiceDiffers(now, choiceOf(course.preview))
            ? track(actions.updateCourse(patchOf(now)))
            : null,
        complete: true,
      }
    },
  })
  const { enabled, mediaId, start } = choice.value
  const [making, setMaking] = useState(false)
  const busy = making || choice.status === 'saving'

  // The video that supplies the starts: the one selected, or the default video.
  const startsVideo = mediaId ? videoOf(mediaId) : videos[0]
  const changed = !locked && choiceDiffers(choice.value, saved)
  const makeClip = preview.state === 'pending' && can('course.publish')
  const resolvedVideo = preview.resolved ? videoOf(preview.resolved.mediaId) : undefined

  async function onPress() {
    if (!makeClip) return choice.flush()
    setMaking(true)
    try {
      await track(actions.makeClip())
    } catch {
      // toasted by actions
    } finally {
      setMaking(false)
    }
  }

  return (
    <Card as="section" className="space-y-4">
      <CardHeader
        title="Hover preview"
        description="Four silent seconds of your course's video, shown on the course card in Explore when a visitor rests the mouse on it. Anyone can see it."
      />
      <div className="space-y-1">
        <label className="flex cursor-pointer items-center gap-2 text-small text-ink">
          <input
            type="checkbox"
            className="size-4 accent-[var(--brand)]"
            checked={enabled}
            disabled={locked}
            onChange={(e) => choice.set((now) => ({ ...now, enabled: e.target.checked }))}
          />
          Show a hover preview on the course card
        </label>
        <p className="text-small text-ink-tertiary">
          Your choice takes effect when you publish. Turning the preview off deletes the clip, and
          turning it on again makes a new one, which uses one of the video's clip changes.
        </p>
      </div>
      <NativeSelect
        label="Video"
        value={mediaId}
        disabled={locked || !enabled}
        onChange={(e) => choice.set((now) => ({ ...now, mediaId: e.target.value, start: '' }))}
      >
        <option value="">Default: the course's first video</option>
        {videos.map((v) => (
          <option key={v.mediaId} value={v.mediaId}>
            {v.lessonTitle}: {v.itemTitle}
          </option>
        ))}
      </NativeSelect>
      {stale ? (
        <p className="text-small text-warning">
          The video you chose is no longer on this course. The default is used.
        </p>
      ) : null}
      <div className="space-y-1">
        <NativeSelect
          label="Start"
          value={start}
          disabled={locked || !enabled || startsVideo?.changesLeft === 0}
          onChange={(e) => choice.set((now) => ({ ...now, start: e.target.value }))}
        >
          <option value="">Default</option>
          {(startsVideo?.starts ?? []).map((s) => (
            <option key={s} value={String(s)}>
              {formatPreviewStart(s)}
            </option>
          ))}
        </NativeSelect>
        {startsVideo ? (
          <p className="text-small text-ink-tertiary">{changesLeftLine(startsVideo.changesLeft)}</p>
        ) : null}
      </div>
      {preview.clipUrl ? (
        <img
          src={preview.clipUrl}
          alt=""
          className="aspect-[4/3] w-full rounded-card object-cover"
        />
      ) : null}
      {preview.resolved && resolvedVideo ? (
        <p className="text-small text-ink-secondary">
          Shows {COURSE_PREVIEW.lengthSeconds} seconds of {resolvedVideo.lessonTitle}:{' '}
          {resolvedVideo.itemTitle}, from {formatPreviewStart(preview.resolved.startSeconds)}.
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <p className="text-small text-ink-secondary">{STATE_SENTENCE[preview.state]}</p>
        {locked && !makeClip ? null : (
          <Button
            type="button"
            size="sm"
            loading={busy}
            disabled={busy || !(changed || makeClip)}
            onClick={onPress}
          >
            {makeClip ? 'Make clip' : 'Save preview'}
          </Button>
        )}
      </div>
    </Card>
  )
}

import type { ArtefactView, CourseView, LessonView } from '@elevate/core'
import { useToast } from '@elevate/web-ui'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useSearchParams } from 'react-router'
import { type CourseActions, stableId, useCourseActions } from './courses'
import { sequenceAgain } from './paths'
import { useCurrentProfile } from './profile'
import { useSaveTracker } from './save-tracker'
import { fileProblem, sendMedia, titleOfFile, type Upload, Uploads } from './uploads'
import { useEditSession } from './use-edit-session'

export type EditorTab = 'curriculum' | 'map' | 'details' | 'publish'
const TABS: readonly EditorTab[] = ['curriculum', 'map', 'details', 'publish']

/**
 * Where someone is in a course. It is the page's address, so that it outlives a reload and the
 * other tabs, and so that "Fix" can lead to one question of one quiz. Lessons and items are named
 * by their `stableId`, which stays the same when a draft is opened or published.
 */
export type Place = {
  tab: EditorTab
  /** The lesson that is open: the item's, when an item is. */
  lesson: LessonView | null
  item: ArtefactView | null
  /**
   * What to go to inside it: a question, a field of the details, a lesson on the map, or `new` for
   * the title of something that was just added.
   */
  at: string | null
  /** Nothing was chosen yet. A wide window shows the first lesson then, and a phone the list. */
  atStart: boolean
}
export type Goal = { tab?: EditorTab; lesson?: string; item?: string; at?: string }

export const itemTarget = (key: string) => `item:${key}`
export const COVER = 'cover'
/** How long a delete can be undone. */
const UNDO_MS = 8000

type Undo = {
  id: number
  message: string
  undo: () => void
  /** False once it is too late, which can be before its time is up. */
  still: () => boolean
}

type Editor = {
  course: CourseView
  locked: boolean
  actions: CourseActions
  place: Place
  /** `replace` is for a move that is not worth a step of the browser's Back. */
  go: (to: Goal, options?: { replace?: boolean }) => void
  uploads: Uploads
  /** Something that was just done and can be taken back for a few seconds. */
  undo: Undo | null
  offerUndo: (message: string, undo: () => void, still?: () => boolean) => void
  undoNow: () => void
}
const Ctx = createContext<Editor | null>(null)

export function useEditor(): Editor {
  const editor = useContext(Ctx)
  if (!editor) throw new Error('useEditor must be used inside EditorProvider')
  return editor
}

const DELETE = 'delete:'
const NONE: readonly string[] = []

/**
 * The course without what was deleted and can still be brought back. The API does not know yet, so
 * the page leaves it out itself, with what the checklist says about it.
 */
export function useWithoutDeleted<C extends CourseView | undefined>(course: C): C {
  const { session, state } = useEditSession()
  const shown = useRef<readonly string[]>(NONE)
  const gone = useSyncExternalStore(session.subscribe, () => {
    const now = session.unsavedKeys().filter((key) => key.startsWith(DELETE))
    if (now.join() !== shown.current.join()) shown.current = now
    return shown.current
  })
  const all = state.phase === 'lost' ? NONE : gone
  return useMemo(() => {
    if (!course || all.length === 0) return course
    const isGone = (row: LessonView | ArtefactView) => all.includes(DELETE + stableId(row))
    const ids = new Set(
      course.lessons.flatMap((l) =>
        isGone(l) ? [l.id] : l.artefacts.filter(isGone).map((a) => a.id),
      ),
    )
    const problems = course.checklist.problems.filter(
      (p) => !ids.has(p.lessonId ?? '') && !ids.has(p.artefactId ?? ''),
    )
    return {
      ...course,
      lessons: course.lessons
        .filter((l) => !ids.has(l.id))
        .map((l) => ({
          ...l,
          prerequisiteIds: l.prerequisiteIds.filter((id) => !ids.has(id)),
          artefacts: l.artefacts.filter((a) => !ids.has(a.id)),
        })),
      checklist: { ...course.checklist, problems },
    }
  }, [course, all])
}

/** What the tabs of a course share, to edit it or to look at it. Inside `SaveTrackerProvider`. */
export function EditorProvider({
  course,
  locked,
  children,
}: {
  course: CourseView
  locked: boolean
  children: ReactNode
}) {
  const actions = useCourseActions(course.id)
  const { profileId } = useCurrentProfile()
  const { session, state } = useEditSession()
  const [params, setParams] = useSearchParams()
  const [uploads] = useState(() => new Uploads(sendMedia(profileId), () => session.addUpload()))

  // Nothing can be put on the course by a tab that does not edit it.
  const { phase } = state
  useEffect(() => {
    if (phase === 'reading' || phase === 'lost') uploads.stopAll()
  }, [phase, uploads])
  useEffect(() => () => uploads.stopAll(), [uploads])

  const place = useMemo((): Place => {
    const tab = TABS.find((t) => t === params.get('tab')) ?? 'curriculum'
    const at = params.get('at')
    const itemKey = params.get('item')
    for (const lesson of course.lessons) {
      const item = lesson.artefacts.find((a) => stableId(a) === itemKey)
      if (item) return { tab, lesson, item, at, atStart: false }
    }
    const chosen = course.lessons.find((l) => stableId(l) === params.get('lesson'))
    return {
      tab,
      lesson: chosen ?? course.lessons[0] ?? null,
      item: null,
      at,
      atStart: !chosen,
    }
  }, [params, course.lessons])

  const go = useCallback(
    (to: Goal, { replace = false } = {}) =>
      setParams(
        (now) => {
          const next = new URLSearchParams(now)
          if (to.tab) next.set('tab', to.tab)
          if (to.lesson !== undefined || to.item !== undefined) {
            next.delete('lesson')
            next.delete('item')
            if (to.item) next.set('item', to.item)
            else if (to.lesson) next.set('lesson', to.lesson)
          }
          next.delete('at')
          if (to.at) next.set('at', to.at)
          return next
        },
        { replace },
      ),
    [setParams],
  )

  const [undo, setUndo] = useState<Undo | null>(null)
  const count = useRef(0)
  const offerUndo = useCallback(
    (message: string, back: () => void, still: () => boolean = () => true) => {
      const id = ++count.current
      setUndo({ id, message, undo: back, still })
      setTimeout(() => setUndo((now) => (now?.id === id ? null : now)), UNDO_MS)
    },
    [],
  )
  const undoNow = useCallback(() => {
    undo?.undo()
    setUndo(null)
  }, [undo])
  // What can no longer be taken back is not offered.
  useEffect(() => {
    if (locked) setUndo(null)
  }, [locked])

  const value = useMemo(
    () => ({ course, locked, actions, place, go, uploads, undo, offerUndo, undoNow }),
    [course, locked, actions, place, go, uploads, undo, offerUndo, undoNow],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Every file this builder was given and has not put away. */
export function useUploads(): readonly Upload[] {
  const { uploads } = useEditor()
  return useSyncExternalStore(uploads.subscribe, uploads.all)
}

export const useUpload = (target: string): Upload | undefined =>
  useUploads().find((u) => u.target === target)

const TITLES: Record<ArtefactView['type'], string> = {
  video: 'New video',
  audio: 'New audio',
  text: 'New reading',
  quiz: 'Quick check',
}

/** What can be done to the lessons and items of a draft. Each keeps the person's place. */
export function useCurriculum() {
  const { course, actions, go, uploads, offerUndo } = useEditor()
  const { session } = useEditSession()
  const { track } = useSaveTracker()
  const { toast } = useToast()

  return useMemo(() => {
    /** The files that can be used. A dropped one may be anything, and is named when it is not. */
    const usable = (kind: 'video' | 'audio', files: readonly File[]) =>
      files.filter((file) => {
        const problem = fileProblem(kind, file)
        if (problem)
          toast({ tone: 'danger', title: `“${file.name}” was not added`, description: problem })
        return !problem
      })
    const lessonNow = (key: string) => actions.current()?.lessons.find((l) => stableId(l) === key)
    const itemNow = (key: string) =>
      actions
        .current()
        ?.lessons.flatMap((l) => l.artefacts)
        .find((a) => stableId(a) === key)
    /** Runs a change of the lessons, and keeps them one after another if they were. */
    const keepingOrder = async (change: () => Promise<CourseView>): Promise<CourseView> => {
      const before = actions.current()
      const after = await track(change())
      const links = before && sequenceAgain(before, after)
      return links ? track(actions.setPaths(links)) : after
    }
    const addLesson = (title: string) => keepingOrder(() => actions.addLesson(title))

    const attach = (key: string, file: File, kind: 'video' | 'audio') =>
      uploads.add({
        target: itemTarget(key),
        kind,
        file,
        attach: async (asset, seconds) => {
          const item = itemNow(key)
          if (!item) return false
          await track(
            actions.updateArtefact(item.id, {
              mediaAssetId: asset.id,
              ...(seconds ? { durationSeconds: seconds } : {}),
            }),
          )
          return true
        },
      })
    const addItem = async (lessonKey: string, type: ArtefactView['type'], title = TITLES[type]) => {
      const lesson = lessonNow(lessonKey)
      if (!lesson) return null
      const next = await track(actions.addArtefact(lesson.id, type, title))
      return next.lessons.find((l) => stableId(l) === lessonKey)?.artefacts.at(-1) ?? null
    }

    /** Takes it off the page at once, and out of the draft when it can no longer be undone. */
    const deleteSoon = (key: string, title: string, remove: () => Promise<unknown> | null) => {
      const change = DELETE + key
      session.change(change, true, {
        label: `deleting “${title}”`,
        ms: UNDO_MS,
        patient: true,
        save: () => ({
          request:
            remove()?.catch((error) => {
              // It is still there, so it shows again.
              setTimeout(() => session.drop(change))
              throw error
            }) ?? null,
          complete: true,
        }),
      })
      offerUndo(
        `“${title}” was deleted`,
        () => void session.drop(change),
        () => session.unsaved(change)?.sending === false,
      )
    }

    return {
      lessonNow,
      itemNow,
      attach,
      async addLesson() {
        const next = await addLesson(`Lesson ${course.lessons.length + 1}`)
        const created = next.lessons.at(-1)
        if (created) go({ tab: 'curriculum', lesson: stableId(created), at: 'new' })
      },
      /** Adds the lessons in this order, and opens the first of them. */
      async addLessons(titles: readonly string[]) {
        let first: string | null = null
        for (const title of titles) {
          const created = (await addLesson(title)).lessons.at(-1)
          if (created && !first) first = stableId(created)
        }
        if (first) go({ lesson: first }, { replace: true })
      },
      /** A lesson for each video, named after its file. */
      async addLessonsFrom(files: readonly File[]) {
        let first: string | null = null
        for (const file of usable('video', files)) {
          const title = titleOfFile(file.name)
          const lesson = (await addLesson(title)).lessons.at(-1)
          const item = lesson && (await addItem(stableId(lesson), 'video', title))
          if (!lesson || !item) continue
          attach(stableId(item), file, 'video')
          first ??= stableId(lesson)
        }
        if (first) go({ lesson: first }, { replace: true })
      },
      async addItem(lessonKey: string, type: ArtefactView['type']) {
        const item = await addItem(lessonKey, type)
        if (item) go({ tab: 'curriculum', item: stableId(item), at: 'new' })
      },
      /** An item for each file, named after it. One file is opened; several are left to arrive. */
      async addFiles(lessonKey: string, kind: 'video' | 'audio', files: readonly File[]) {
        const good = usable(kind, files)
        for (const file of good) {
          const item = await addItem(lessonKey, kind, titleOfFile(file.name))
          if (!item) continue
          attach(stableId(item), file, kind)
          if (good.length === 1) go({ tab: 'curriculum', item: stableId(item) })
        }
      },
      reorderLessons: (ids: string[]) =>
        void keepingOrder(() => actions.reorderLessons(ids)).catch(() => {}),
      reorderItems: (lesson: LessonView, ids: string[]) =>
        void track(actions.reorderArtefacts(lesson.id, ids)).catch(() => {}),
      async moveItem(item: ArtefactView, to: LessonView) {
        await track(actions.moveArtefact(item.id, to.id))
      },
      setPrerequisites: (lesson: LessonView, ids: string[]) =>
        void track(actions.setPrerequisites(lesson.id, ids)).catch(() => {}),
      setPaths: (links: Parameters<CourseActions['setPaths']>[0]) => track(actions.setPaths(links)),
      deleteLesson(lesson: LessonView) {
        const key = stableId(lesson)
        const at = course.lessons.findIndex((l) => l.id === lesson.id)
        const next = course.lessons[at + 1] ?? course.lessons[at - 1]
        deleteSoon(key, lesson.title, () => {
          const now = lessonNow(key)
          if (!now) return null
          for (const a of now.artefacts) uploads.cancel(itemTarget(stableId(a)))
          return keepingOrder(() => actions.deleteLesson(now.id))
        })
        go({ lesson: next ? stableId(next) : '' }, { replace: true })
      },
      deleteItem(lesson: LessonView, item: ArtefactView) {
        const key = stableId(item)
        deleteSoon(key, item.title, () => {
          uploads.cancel(itemTarget(key))
          const now = itemNow(key)
          return now ? track(actions.deleteArtefact(now.id)) : null
        })
        go({ lesson: stableId(lesson) }, { replace: true })
      },
    }
  }, [course, actions, go, uploads, offerUndo, session, track, toast])
}

export type Curriculum = ReturnType<typeof useCurriculum>

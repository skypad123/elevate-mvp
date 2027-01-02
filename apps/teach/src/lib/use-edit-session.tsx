import { type CourseView, DRAFT_LOCK_HEADER } from '@elevate/core'
import { useToast } from '@elevate/web-ui'
import { ApiError, errorMessage, unwrap, usePortalAuth } from '@elevate/web-ui/portal'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { api } from './api'
import { EditSession, type EditState } from './edit-session'
import { courseKeys } from './keys'
import { useCurrentProfile } from './profile'
import type { Save } from './unsaved'

/** Whether an error is the API refusing an edit for want of the draft's lock, and who has it. */
export function lostTo(error: unknown): { holder: string | null } | null {
  if (!(error instanceof ApiError) || error.code !== 'draft_locked') return null
  return { holder: (error.details as { holder?: string | null } | undefined)?.holder ?? null }
}

/** The request option that says which tab is editing. */
export const lockHeader = (token: string | null) => ({
  headers: (token ? { [DRAFT_LOCK_HEADER]: token } : {}) as Record<string, string>,
})

/** Outside the builder nobody edits, so a part of it that is shown alone only reads. */
const nowhere = new EditSession({
  take: () => Promise.reject(new Error('there is no course to edit here')),
  renew: async () => {},
  release: async () => {},
  refresh: async () => {},
  lostTo: () => null,
})
const Ctx = createContext(nowhere)

/** One course's builder. Give it the course's ID as its key. */
export function EditSessionProvider({
  courseId,
  children,
}: {
  courseId: string
  children: ReactNode
}) {
  const { profileId } = useCurrentProfile()
  const { beforeSignOut } = usePortalAuth()
  const queryClient = useQueryClient()
  const [session] = useState(() => {
    const lock = api.teach.profiles[':profileId'].courses[':id'].lock
    const param = { profileId, id: courseId }
    const queryKey = courseKeys.detail(profileId, courseId)
    /** The page must not go on showing a lock that this tab no longer has. */
    const forgetLock = () =>
      queryClient.setQueryData<CourseView>(
        queryKey,
        (course) => course && { ...course, lock: null },
      )
    const created: EditSession = new EditSession({
      take: async (takeOverFrom) => {
        const taken = await unwrap(await lock.$post({ param, json: { takeOverFrom } }))
        // The draft as it is now: what this tab showed may be a few seconds old.
        queryClient.setQueryData(queryKey, taken.course as CourseView)
        return taken.token
      },
      renew: async () => unwrap(await lock.$put({ param }, lockHeader(created.token))),
      release: async (token) => {
        try {
          await unwrap(await lock.$delete({ param }, lockHeader(token)))
        } finally {
          forgetLock()
          void queryClient.invalidateQueries({ queryKey })
        }
      },
      refresh: async () => {
        forgetLock()
        await queryClient.refetchQueries({ queryKey })
      },
      lostTo: (error) => {
        // The course may not be theirs any more (ADR 029), or what they changed in it is gone. The
        // course is read again, and the page shows which.
        if (error instanceof ApiError && error.status === 404)
          void queryClient.invalidateQueries({ queryKey })
        return lostTo(error)
      },
    })
    return created
  })
  useEffect(() => {
    // Browsers hold back the timers of a tab that is out of sight.
    const seen = () => {
      if (document.visibilityState === 'visible') void session.tick()
    }
    const closing = (event: BeforeUnloadEvent) => {
      if (session.token && (session.hasUnsaved() || session.hasUploads())) event.preventDefault()
    }
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('beforeunload', closing)
    const stay = beforeSignOut(() => session.leave())
    return () => {
      document.removeEventListener('visibilitychange', seen)
      window.removeEventListener('beforeunload', closing)
      stay()
      void session.leave()
    }
  }, [session, beforeSignOut])
  return <Ctx.Provider value={session}>{children}</Ctx.Provider>
}

export function useEditSession(): { session: EditSession; state: EditState } {
  const session = useContext(Ctx)
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState)
  return { session, state }
}

/** Takes the lock, from the person named when there is one, and says so when it cannot be had. */
export function useStartEditing(courseId: string) {
  const { session } = useEditSession()
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  return useCallback(
    async (from: string | null = null) => {
      try {
        await session.start(from)
      } catch (error) {
        toast({
          tone: 'danger',
          title: 'Could not start editing',
          description: errorMessage(error),
        })
        void queryClient.invalidateQueries({ queryKey: courseKeys.detail(profileId, courseId) })
      }
    },
    [session, profileId, courseId, queryClient, toast],
  )
}

/**
 * A value that is edited here and saved by the session: after `ms` without a change when it is
 * given, and in any case every minute, when the person finishes, and when this part of the page
 * goes away. It starts as what was typed here before and is not saved yet, else as `initial`.
 *
 * `save` may run after this part of the page has gone, so it reads the course from
 * `actions.current()` and not from its props.
 */
export function useUnsaved<T>(
  key: string,
  initial: () => T,
  how: { label: string; save: Save<T>; ms?: number; patient?: boolean },
) {
  const { session } = useEditSession()
  const [value, setValue] = useState<T>(() => session.unsaved<T>(key)?.value ?? initial())
  const latest = useRef(value)
  const status = useSyncExternalStore(session.subscribe, () => {
    const change = session.unsaved(key)
    return !change ? 'saved' : change.sending ? 'saving' : 'unsaved'
  })
  useEffect(() => () => void session.unsaved(key)?.flush(), [session, key])
  return {
    value,
    status,
    set: (next: T | ((now: T) => T)) => {
      latest.current = next instanceof Function ? next(latest.current) : next
      setValue(latest.current)
      session.change(key, latest.current, how)
    },
    /** Saves now. */
    flush: () => void session.unsaved(key)?.flush(),
  }
}

/** For a rich text editor, which hands its text over after a pause: gives it its `flushRef`. */
export function useTextFlush(label: string) {
  const { session } = useEditSession()
  const ref = useRef<(() => boolean) | null>(null)
  useEffect(() => {
    const flush = () => ref.current?.() ?? true
    const remove = session.addFlush(flush, label)
    return () => {
      flush()
      remove()
    }
  }, [session, label])
  return ref
}

/**
 * The key of an editor that keeps what it shows in its own state. Someone who reads gets a new
 * editor whenever `value` changes, so the page follows the person who edits. Someone who edits
 * keeps the one they type in, also after they lost the lock, so nothing vanishes from the page.
 */
export function useEditorKey(id: string, value: unknown): string {
  const { phase } = useEditSession().state
  const shown = useRef({ value, version: 0 })
  if (phase === 'editing' || phase === 'stopping' || phase === 'lost') return `${id}:edit`
  if (shown.current.value !== value) shown.current = { value, version: shown.current.version + 1 }
  return `${id}:${shown.current.version}`
}

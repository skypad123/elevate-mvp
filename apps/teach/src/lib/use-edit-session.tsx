import { type CourseView, DRAFT_LOCK_HEADER } from '@elevate/core'
import { useToast } from '@elevate/web-ui'
import { ApiError, errorMessage, unwrap } from '@elevate/web-ui/portal'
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
import { Debounced } from './debounce'
import { EditSession, type EditState, type Saver } from './edit-session'
import { courseKeys } from './keys'
import { useCurrentProfile } from './profile'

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
  const queryClient = useQueryClient()
  const [session] = useState(() => {
    const lock = api.teach.profiles[':profileId'].courses[':id'].lock
    const param = { profileId, id: courseId }
    const created: EditSession = new EditSession({
      take: async (takeOver) => {
        const taken = await unwrap(await lock.$post({ param, json: { takeOver } }))
        // The draft as it is now: what this tab showed may be a few seconds old.
        queryClient.setQueryData(courseKeys.detail(profileId, courseId), taken.course as CourseView)
        return taken.token
      },
      renew: async () => unwrap(await lock.$put({ param }, lockHeader(created.token))),
      release: async (token) => unwrap(await lock.$delete({ param }, lockHeader(token))),
      lostTo,
    })
    return created
  })
  useEffect(() => {
    // Browsers hold back the timers of a tab that is out of sight.
    const seen = () => {
      if (document.visibilityState === 'visible') void session.tick()
    }
    document.addEventListener('visibilitychange', seen)
    return () => {
      document.removeEventListener('visibilitychange', seen)
      session.leave()
    }
  }, [session])
  return <Ctx.Provider value={session}>{children}</Ctx.Provider>
}

export function useEditSession(): { session: EditSession; state: EditState } {
  const session = useContext(Ctx)
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState)
  return { session, state }
}

/** Takes the lock and says so when it cannot be had. */
export function useStartEditing(courseId: string) {
  const { session } = useEditSession()
  const { profileId } = useCurrentProfile()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  return useCallback(
    async (takeOver = false) => {
      try {
        await session.start(takeOver)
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
 * Saves a part of the page every minute, when the person finishes editing, and when the part goes
 * away, such as on moving to another item or tab.
 */
export function useSaver(save: Saver): void {
  const { session } = useEditSession()
  const latest = useRef(save)
  latest.current = save
  useEffect(() => {
    const remove = session.addSaver(() => latest.current())
    return () => {
      remove()
      if (session.token) latest.current()
    }
  }, [session])
}

/** A stable function that saves after `ms` of inactivity, and earlier when `useSaver` would. */
export function useDebounced<A extends unknown[]>(
  fn: (...args: A) => Promise<unknown> | undefined,
  ms = 600,
): (...args: A) => void {
  const { session } = useEditSession()
  const [debounced] = useState(() => new Debounced<A>(() => {}, ms))
  // Once someone has taken over, what is waiting stays on the page.
  debounced.fn = (...args) => (session.token ? fn(...args) : undefined)
  useSaver(debounced.flush)
  return debounced.call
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

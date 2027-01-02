import type {
  MediaAssetView,
  MediaKind,
  StorageLimitDetails,
  UploadInstructions,
} from '@elevate/core'
import { ACCEPTED_MIME, formatBytes } from '@elevate/core'
import { fontStacks } from '@elevate/tokens'
import MuxUploader from '@mux/mux-uploader-react'
import {
  CheckCircle2,
  CircleAlert,
  FileAudio,
  FileText,
  Film,
  ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react'
import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react'
import { cn } from '../lib/cn'
import { ApiError, type PortalApi, unwrap } from '../portal/api'
import { useErrorMessage } from '../preferences/errors'
import { useT } from '../preferences/PreferencesProvider'
import { Badge, statusTone } from './Badge'
import { Button } from './Button'

type Phase =
  | { kind: 'idle' }
  | { kind: 'requesting' }
  | { kind: 'uploading'; percent: number; instructions: UploadInstructions }
  | { kind: 'processing'; asset: MediaAssetView }
  | { kind: 'error'; message: string }

export type MediaUploaderProps = {
  api: PortalApi
  kind: MediaKind
  value: MediaAssetView | null
  onChange: (asset: MediaAssetView | null) => void
  /** Told when a file starts to upload, and again when it is ready, has failed or was given up. */
  onBusy?: (busy: boolean) => void
  /**
   * The organisation the file belongs to. Set it for an organisation's own media (course content,
   * thumbnails, its picture), so everyone in it can use the file; leave it out for a
   * person's own files, such as a teaching sample sent with an application.
   */
  profileId?: string
  label?: string
  hint?: string
  disabled?: boolean
  className?: string
}

const KIND_ICON = { video: Film, audio: FileAudio, image: ImageIcon, document: FileText } as const

/**
 * A failed upload rejects with a plain Error. Its message is for logs, not for the reader:
 * `errorMessage` shows its own sentence for anything that is not an API error.
 */
function putWithProgress(
  url: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`))
    xhr.onerror = () => reject(new Error('Upload failed'))
    xhr.send(file)
  })
}

/**
 * Picks a file, asks the API for an upload target and uploads it. After a plain PUT it asks the
 * API to complete the upload, and polls only if the asset is not ready yet. A Mux upload
 * (UpChunk) is polled until the provider reports it ready.
 */
export function MediaUploader({
  api,
  kind,
  value,
  onChange,
  onBusy,
  profileId,
  label,
  hint,
  disabled,
  className,
}: MediaUploaderProps) {
  const t = useT()
  const errorMessage = useErrorMessage()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const inputRef = useRef<HTMLInputElement>(null)
  const pollRef = useRef<number | null>(null)
  const Icon = KIND_ICON[kind]
  // Mux's own uploader waits for the person before it starts.
  const [started, setStarted] = useState(false)
  const busy =
    phase.kind === 'requesting' ||
    phase.kind === 'processing' ||
    (phase.kind === 'uploading' && (phase.instructions.mode === 'put' || started))
  const tellBusy = useRef(onBusy)
  tellBusy.current = onBusy
  useEffect(() => {
    if (!busy) return
    tellBusy.current?.(true)
    return () => tellBusy.current?.(false)
  }, [busy])

  const stopPolling = useCallback(() => {
    if (pollRef.current) window.clearInterval(pollRef.current)
    pollRef.current = null
  }, [])
  useEffect(() => stopPolling, [stopPolling])

  const pollUntilReady = useCallback(
    (assetId: string) => {
      stopPolling()
      const tick = async () => {
        try {
          const { asset } = await unwrap(
            await api.media.assets[':id'].$get({ param: { id: assetId } }),
          )
          if (asset.status === 'ready') {
            stopPolling()
            setPhase({ kind: 'idle' })
            onChange(asset)
          } else if (asset.status === 'errored') {
            stopPolling()
            setPhase({
              kind: 'error',
              message: asset.errorMessage ?? t('ui.upload.processingFailed'),
            })
          } else {
            setPhase({ kind: 'processing', asset })
          }
        } catch (error) {
          stopPolling()
          setPhase({ kind: 'error', message: errorMessage(error) })
        }
      }
      void tick()
      pollRef.current = window.setInterval(tick, 3000)
    },
    [api, onChange, stopPolling, t, errorMessage],
  )

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setStarted(false)
    setPhase({ kind: 'requesting' })
    try {
      const instructions = await unwrap(
        await api.media.uploads.$post({
          json: {
            kind,
            filename: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            ...(profileId ? { profileId } : {}),
          },
        }),
      )
      if (instructions.mode === 'put') {
        setPhase({ kind: 'uploading', percent: 0, instructions })
        await putWithProgress(instructions.uploadUrl, file, (percent) =>
          setPhase({ kind: 'uploading', percent, instructions }),
        )
        // The API marks a stored file ready only when asked to complete the upload. Until it
        // answers, the button keeps its uploading state.
        const { asset } = await unwrap(
          await api.media.assets[':id'].complete.$post({ param: { id: instructions.asset.id } }),
        )
        if (asset.status === 'ready') {
          stopPolling()
          setPhase({ kind: 'idle' })
          onChange(asset)
        } else {
          // Not reached today: `complete` answers a ready asset or refuses. Polling keeps an end
          // state if the route ever answers an asset that is still processing.
          pollUntilReady(asset.id)
        }
      } else {
        // Mux: render the uploader, which streams the file; we poll once it reports success.
        setPhase({ kind: 'uploading', percent: 0, instructions })
        pendingFile.current = file
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === 'storage_limit') {
        const { usedBytes, limitBytes } = error.details as StorageLimitDetails
        setPhase({
          kind: 'error',
          message: t('ui.upload.storageLimit', {
            left: formatBytes(Math.max(0, limitBytes - usedBytes)),
            limit: formatBytes(limitBytes),
          }),
        })
        return
      }
      setPhase({ kind: 'error', message: errorMessage(error) })
    }
  }

  const pendingFile = useRef<File | null>(null)

  const clear = () => {
    stopPolling()
    pendingFile.current = null
    setPhase({ kind: 'idle' })
    onChange(null)
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? <p className="text-small-strong text-ink-secondary">{label}</p> : null}
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={ACCEPTED_MIME[kind].join(',')}
        onChange={handleFile}
        disabled={disabled}
      />

      {value && phase.kind === 'idle' ? (
        <div className="flex items-center gap-3 rounded-card border border-border bg-surface p-3">
          {kind === 'image' && value.url ? (
            <img src={value.url} alt="" className="size-16 rounded-sm object-cover" />
          ) : (
            <span className="flex size-12 items-center justify-center rounded-sm bg-brand-tint text-brand-fg">
              <Icon className="size-6" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-small-strong text-ink">{value.filename}</p>
            <div className="mt-1 flex items-center gap-2">
              <Badge tone={statusTone[value.status] ?? 'neutral'}>
                {t(`ui.mediaStatus.${value.status}`)}
              </Badge>
              {value.durationSeconds ? (
                <span className="text-note text-ink-tertiary">
                  {t('ui.upload.minutes', { count: Math.round(value.durationSeconds / 60) })}
                </span>
              ) : null}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={disabled}
          >
            {t('ui.upload.replace')}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('common.remove')}
            onClick={clear}
            disabled={disabled}
          >
            <X className="size-4" />
          </Button>
        </div>
      ) : phase.kind === 'uploading' && phase.instructions.mode === 'mux' ? (
        <div className="rounded-card border border-border bg-surface p-3">
          <MuxUploader
            endpoint={phase.instructions.uploadUrl}
            noDrop
            onUploadStart={() => setStarted(true)}
            onProgress={(e) =>
              setPhase((p) =>
                p.kind === 'uploading'
                  ? { ...p, percent: Math.round((e as CustomEvent<number>).detail) }
                  : p,
              )
            }
            onSuccess={() => pollUntilReady(phase.instructions.asset.id)}
            onUploadError={(e) =>
              setPhase({
                kind: 'error',
                message:
                  (e as CustomEvent<{ message?: string }>).detail?.message ?? t('ui.upload.failed'),
              })
            }
            style={
              {
                '--uploader-font-family': fontStacks.sans,
                '--progress-bar-fill-color': 'var(--accent-line)',
              } as React.CSSProperties
            }
          />
          <p className="mt-2 text-note text-ink-tertiary">{t('ui.upload.toVideoPipeline')}</p>
        </div>
      ) : (
        <button
          type="button"
          disabled={
            disabled ||
            phase.kind === 'requesting' ||
            phase.kind === 'uploading' ||
            phase.kind === 'processing'
          }
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex w-full flex-col items-center gap-2 rounded-card border border-dashed border-border-strong bg-surface-muted px-4 py-8 text-center transition-colors hover:border-brand hover:bg-brand-tint/40 disabled:cursor-default disabled:hover:border-border-strong disabled:hover:bg-surface-muted',
            phase.kind === 'error' && 'border-danger',
          )}
        >
          {phase.kind === 'requesting' || phase.kind === 'processing' ? (
            <Loader2 className="size-6 animate-spin text-brand-fg" />
          ) : phase.kind === 'error' ? (
            <CircleAlert className="size-6 text-danger" />
          ) : phase.kind === 'uploading' ? (
            <Upload className="size-6 text-brand-fg" />
          ) : (
            <Icon className="size-6 text-brand-fg" />
          )}
          <span className="text-small-strong text-ink">
            {phase.kind === 'requesting'
              ? t('ui.upload.preparing')
              : phase.kind === 'uploading'
                ? t('ui.upload.uploading', { percent: phase.percent })
                : phase.kind === 'processing'
                  ? t('ui.upload.processing')
                  : phase.kind === 'error'
                    ? phase.message
                    : t(`ui.upload.${kind}`)}
          </span>
          {phase.kind === 'uploading' ? (
            <span className="h-1.5 w-full max-w-xs overflow-hidden bg-border">
              <span
                className="block h-full bg-accent-line transition-[width]"
                style={{ width: `${phase.percent}%` }}
              />
            </span>
          ) : null}
          {phase.kind === 'processing' ? (
            <span className="text-note text-ink-tertiary">{t('ui.upload.processing.hint')}</span>
          ) : null}
          {phase.kind === 'idle' && hint ? (
            <span className="text-note text-ink-tertiary">{hint}</span>
          ) : null}
          {phase.kind === 'error' ? (
            <span className="text-note text-ink-secondary">{t('ui.upload.retry')}</span>
          ) : null}
        </button>
      )}
      {value && phase.kind === 'idle' && value.status === 'ready' ? (
        <p className="flex items-center gap-1 text-note text-success">
          <CheckCircle2 className="size-3.5" /> {t('ui.upload.ready')}
        </p>
      ) : null}
    </div>
  )
}

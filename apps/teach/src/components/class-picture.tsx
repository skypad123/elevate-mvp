import { Button } from '@elevate/web-ui'
import { ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { useCurrentProfile } from '../lib/profile'
import { fileProblem, sendMedia, uploadError } from '../lib/uploads'
import { pickFiles } from './add-item'

export type Picture = { id: string; url: string | null }

/** Chooses the picture of a class or a template, uploads it and hands it over. */
export function PictureButtons({
  picture,
  onChange,
  onBusy,
}: {
  picture: Picture | null
  onChange: (picture: Picture | null) => void
  onBusy: (busy: boolean) => void
}) {
  const { profileId } = useCurrentProfile()
  const [percent, setPercent] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  async function use([file]: File[]) {
    if (!file) return
    const refused = fileProblem('image', file)
    setProblem(refused)
    if (refused) return
    setPercent(0)
    onBusy(true)
    try {
      const asset = await sendMedia(profileId)(
        file,
        'image',
        setPercent,
        new AbortController().signal,
      )
      onChange({ id: asset.id, url: asset.url })
    } catch (error) {
      setProblem(uploadError(error))
    } finally {
      setPercent(null)
      onBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        icon={ImageIcon}
        className="w-full"
        loading={percent !== null}
        onClick={() => pickFiles('image', (files) => void use(files))}
      >
        {percent !== null ? `Uploading, ${percent}%` : picture ? 'Change picture' : 'Add a picture'}
      </Button>
      {picture && percent === null ? (
        <Button variant="ghost" size="sm" className="w-full" onClick={() => onChange(null)}>
          Remove picture
        </Button>
      ) : null}
      {problem ? (
        <p role="alert" className="text-small text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  )
}

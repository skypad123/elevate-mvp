import { Button, Dialog } from '@elevate/web-ui'
import { useT } from '@elevate/web-ui/preferences'
import type { Move } from './shared'

/** Asks before a move that someone else notices. It closes only when the move worked. */
export function AskFirst({
  move,
  busy,
  onClose,
  onConfirm,
}: {
  move: Move | null
  busy: string | null
  onClose: () => void
  onConfirm: (move: Move) => void
}) {
  const t = useT()
  return (
    <Dialog
      open={!!move}
      onOpenChange={(open) => !open && onClose()}
      title={move?.title ?? ''}
      description={move?.description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={move?.danger ? 'danger' : 'primary'}
            loading={!!move && busy === move.key}
            onClick={() => move && onConfirm(move)}
          >
            {move?.confirm}
          </Button>
        </>
      }
    />
  )
}

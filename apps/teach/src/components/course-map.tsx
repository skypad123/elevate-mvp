import type { LessonView } from '@elevate/core'
import { validateDag } from '@elevate/core'
import { cn } from '@elevate/web-ui'
import {
  Background,
  type Connection,
  Controls,
  type Edge,
  Handle,
  MarkerType,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { type CSSProperties, useMemo } from 'react'
import { linksOf, opensWhen } from '../lib/paths'

type LessonNode = Node<
  { label: string; opens: string; chosen: boolean; linking: boolean; onChoose: () => void },
  'lesson'
>

function LessonBox({ data }: NodeProps<LessonNode>) {
  const dot = cn(
    '!size-3 !border-2 !border-surface !bg-brand',
    !data.linking && '!pointer-events-none !opacity-0',
  )
  return (
    <>
      <Handle type="target" position={Position.Left} className={dot} />
      <button
        type="button"
        aria-pressed={data.chosen}
        onClick={data.onChoose}
        className={cn(
          'nodrag nopan block w-60 cursor-pointer rounded-card border bg-surface px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus',
          data.chosen
            ? 'border-brand ring-1 ring-brand'
            : 'border-border-strong hover:border-brand',
        )}
      >
        <span className="block truncate text-small-strong text-ink">{data.label}</span>
        <span className="block truncate text-note text-ink-tertiary">{data.opens}</span>
      </button>
      <Handle type="source" position={Position.Right} className={dot} />
    </>
  )
}
const nodeTypes = { lesson: LessonBox }

/**
 * The course as a picture: lessons in the order they can be taken, arrows from a lesson to the one
 * it opens. A lesson can be pressed, and with `onLink` one can be dragged to another.
 */
export function CourseMap({
  lessons,
  chosen,
  onChoose,
  onLink,
}: {
  lessons: LessonView[]
  chosen: string | null
  onChoose: (lessonId: string) => void
  onLink?: (from: string, to: string) => void
}) {
  const { nodes, edges } = useMemo(() => {
    const links = linksOf(lessons)
    const dag = validateDag(
      lessons.map((l) => l.id),
      links,
    )
    const order = dag.ok ? dag.order : lessons.map((l) => l.id)
    const layer = new Map<string, number>()
    const counts = new Map<number, number>()
    const nodes = order.flatMap((id): LessonNode[] => {
      const at = lessons.findIndex((l) => l.id === id)
      const lesson = lessons[at]
      if (!lesson) return []
      const before = lesson.prerequisiteIds
      const depth = before.length ? Math.max(...before.map((p) => (layer.get(p) ?? 0) + 1)) : 0
      layer.set(id, depth)
      const row = counts.get(depth) ?? 0
      counts.set(depth, row + 1)
      return [
        {
          id,
          type: 'lesson',
          position: { x: depth * 320, y: row * 100 },
          data: {
            label: `${at + 1}. ${lesson.title}`,
            opens: opensWhen(lessons, lesson),
            chosen: id === chosen,
            linking: !!onLink,
            onChoose: () => onChoose(id),
          },
        },
      ]
    })
    const edges: Edge[] = links.map((e) => ({
      id: `${e.prerequisiteId}->${e.lessonId}`,
      source: e.prerequisiteId,
      target: e.lessonId,
      style: { stroke: 'var(--brand)', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--brand)' },
    }))
    return { nodes, edges }
  }, [lessons, chosen, onChoose, onLink])

  return (
    <div className="h-[380px] overflow-hidden rounded-card border border-border bg-surface-muted lg:h-[max(380px,calc(100vh-30rem))]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ maxZoom: 1, padding: 0.1 }}
        nodesDraggable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        nodesConnectable={!!onLink}
        connectOnClick={false}
        elementsSelectable={false}
        zoomOnScroll={false}
        preventScrolling={false}
        onConnect={({ source, target }: Connection) => onLink?.(source, target)}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={24} color="var(--border)" />
        <Controls
          showInteractive={false}
          style={
            {
              '--xy-controls-button-background-color': 'var(--surface)',
              '--xy-controls-button-background-color-hover': 'var(--surface-muted)',
              '--xy-controls-button-color': 'var(--ink)',
              '--xy-controls-button-color-hover': 'var(--ink)',
              '--xy-controls-button-border-color': 'var(--border)',
            } as CSSProperties
          }
        />
      </ReactFlow>
    </div>
  )
}

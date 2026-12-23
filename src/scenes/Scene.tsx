import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import type { MountedScene } from './engine'
import type { SceneProps } from './objects'

/**
 * A 3D object on its own stage. three.js loads only when one of these is on screen. If the
 * phone can't draw 3D the stage simply isn't there: everything it shows is also in the text.
 * Keep `props` stable (useMemo) when it holds a list.
 */
export function Scene<K extends keyof SceneProps>({ name, props, label, className }: { name: K; props: SceneProps[K]; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const scene = useRef<MountedScene<SceneProps[K]> | null>(null)
  const latest = useRef(props)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    latest.current = props
    scene.current?.update(props)
  }, [props])

  useEffect(() => {
    const stop = new AbortController()
    void Promise.all([import('./engine'), import('./objects')])
      .then(([engine, { SCENES }]) => {
        if (stop.signal.aborted || !ref.current) return
        scene.current = engine.mountScene(ref.current, SCENES[name] as never, latest.current) as MountedScene<SceneProps[K]>
      })
      .catch(() => !stop.signal.aborted && setFailed(true))
    return () => {
      stop.abort()
      scene.current?.dispose()
      scene.current = null
    }
  }, [name])

  if (failed) return null
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={cn('relative cursor-grab touch-pan-y overflow-hidden rounded-2xl', className)}
      style={{ background: 'radial-gradient(circle at 50% 40%, #1c3f2d, #0b1711 74%)' }}
    />
  )
}

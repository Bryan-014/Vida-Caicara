import type { PointerEvent } from 'react'
import type { GameRuntime } from '../../core/input/runtime'
import { adjustCameraPitch } from '../../core/input/runtime'
import type { CameraMode } from '../../shared/types/game'

export function MobileControls({ runtime, onPause, onCamera }: { runtime: GameRuntime; onPause: () => void; onCamera: () => void }) {
  const updateStick = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const dx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.36)
    const dy = (event.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.36)
    const length = Math.hypot(dx, dy), scale = length > 1 ? 1 / length : 1
    runtime.input.right = dx * scale
    runtime.input.forward = -dy * scale
  }
  const stopStick = () => { runtime.input.right = 0; runtime.input.forward = 0 }
  const lookStart = (event: PointerEvent<HTMLDivElement>) => { event.currentTarget.setPointerCapture(event.pointerId); (event.currentTarget as HTMLDivElement).dataset.x = String(event.clientX); (event.currentTarget as HTMLDivElement).dataset.y = String(event.clientY) }
  const lookMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = event.currentTarget
    if (!el.hasPointerCapture(event.pointerId)) return
    const lastX = Number(el.dataset.x), lastY = Number(el.dataset.y)
    runtime.camera.yaw -= (event.clientX - lastX) * runtime.camera.sensitivity * 1.7
    runtime.camera.pitch = adjustCameraPitch(runtime.camera.pitch, event.clientY - lastY, runtime.camera.sensitivity, runtime.mode, 1.7, runtime.debug.fly)
    el.dataset.x = String(event.clientX); el.dataset.y = String(event.clientY)
  }
  return <div className="mobile-controls" aria-label="Controles de toque">
    <div className="joystick" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); updateStick(e) }} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) updateStick(e) }} onPointerUp={stopStick} onPointerCancel={stopStick}><span /></div>
    <div className="look-pad" onPointerDown={lookStart} onPointerMove={lookMove} aria-label="Arraste para controlar a câmera" />
    <div className="mobile-actions">
      <button className="touch-button" onPointerDown={() => { runtime.input.sprint = true }} onPointerUp={() => { runtime.input.sprint = false }} onPointerCancel={() => { runtime.input.sprint = false }}>Correr</button>
      <button className="touch-button jump-button" onPointerDown={() => { runtime.input.jumpQueued = true }}>Pular</button>
      <button className="touch-button" onClick={onCamera} aria-label={`Alternar câmera, atual ${runtime.mode}`}>Câmera</button>
      <button className="touch-button pause-touch" onClick={onPause}>Ⅱ</button>
    </div>
  </div>
}
export type { CameraMode }

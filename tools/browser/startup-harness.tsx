// Development-only integration harness. Not an entry point of the production build.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from '../../src/app/App'
import '../../src/styles.css'

const originalFetch = window.fetch.bind(window)
let mapFailure = false
window.fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  if (mapFailure && (url.includes('/maps/sectors/') || url.includes('/maps/streaming/'))) return Promise.resolve(new Response('Falha HTTP injetada pelo teste', { status: 503 }))
  return originalFetch(input, init)
}

function TestControls() {
  return <aside aria-label="Controles do teste de inicialização" style={{ position: 'fixed', bottom: 48, left: 8, zIndex: 100, background: '#183b39', padding: 8 }}>
    <label><input type="checkbox" onChange={(event) => { mapFailure = event.target.checked }} /> Simular HTTP 503 do mapa</label>
    <button onClick={() => {
      const canvas = document.querySelector('canvas')
      const extension = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')
      if (!extension) throw new Error('Extensão WEBGL_lose_context indisponível neste navegador de teste')
      extension.loseContext()
    }}>Simular perda do contexto WebGL</button>
  </aside>
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
createRoot(document.getElementById('startup-test-controls')!).render(<TestControls />)

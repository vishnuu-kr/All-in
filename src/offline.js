import { useState, useEffect } from 'react'
export const build = __BUILD__
const sw = navigator.serviceWorker
export function useOffline() {
  const [ready, set] = useState(false),
    [waiting, wait] = useState(null)
  useEffect(() => {
    if (!import.meta.env.PROD || location.protocol === 'file:' || !sw) return
    let update = false
    const verify = () => {
      const controller = sw.controller
      if (!controller) return
      const ch = new MessageChannel()
      ch.port1.onmessage = (e) => {
        set(e.data === build)
        ch.port1.close()
      }
      controller.postMessage('verify', [ch.port2])
    }
    const changed = () => {
      if (update) location.reload()
      else {
        wait(null)
        verify()
      }
    }
    sw.addEventListener('controllerchange', changed)
    window.addEventListener('pageshow', verify)
    sw.register('./sw.js')
      .then((reg) => {
        const check = () => {
          if (!reg.waiting || reg.waiting === sw.controller) wait(null)
          else if (sw.controller)
            wait(() => () => {
              update = true
              reg.waiting?.postMessage('apply')
            })
          verify()
        }
        const track = () => reg.installing?.addEventListener('statechange', check)
        reg.addEventListener('updatefound', track)
        track()
        check()
        sw.ready.then(check)
      })
      .catch(() => set(false))
    return () => {
      sw.removeEventListener('controllerchange', changed)
      window.removeEventListener('pageshow', verify)
    }
  }, [])
  return { ready, waiting }
}

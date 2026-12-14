import { act } from 'react'
import { createRoot } from 'react-dom/client'

export async function mountDom(element) {
  document.body.innerHTML = '<div id="root"></div>'
  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => root.render(element))

  return {
    container,
    async cleanup() {
      await act(async () => root.unmount())
      container.remove()
    },
  }
}

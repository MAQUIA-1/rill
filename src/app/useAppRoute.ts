import { useEffect, useRef, useState } from 'react'

type Destination = { hash: string; index?: number }

const position = () => history.state?.rillIndex as number | undefined

export function useAppRoute() {
  const [hash, setHash] = useState(() => location.hash)
  const [dirty, setDirty] = useState(false)
  const [destination, setDestination] = useState<Destination>()
  const currentIndex = useRef(position() ?? 0)
  const externalNavigation = useRef(false)

  useEffect(() => {
    if (position() === undefined) history.replaceState({ ...history.state, rillIndex: currentIndex.current }, '')
  }, [])

  useEffect(() => {
    function onHashChange() {
      if (location.hash === hash) {
        if (externalNavigation.current) {
          externalNavigation.current = false
          setDestination(undefined)
        }
        return
      }
      const index = position()
      if (dirty) {
        externalNavigation.current = true
        setDestination({ hash: location.hash, index })
      } else {
        currentIndex.current = index ?? currentIndex.current + 1
        if (index === undefined) history.replaceState({ ...history.state, rillIndex: currentIndex.current }, '')
        setHash(location.hash)
      }
    }

    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('hashchange', onHashChange)
    if (dirty) window.addEventListener('beforeunload', beforeUnload)
    return () => {
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [dirty, hash])

  function go(next: string) {
    if (next !== location.hash) {
      currentIndex.current += 1
      history.pushState({ rillIndex: currentIndex.current }, '', next || location.pathname + location.search)
    } else {
      currentIndex.current = position() ?? currentIndex.current + 1
      if (position() === undefined) history.replaceState({ ...history.state, rillIndex: currentIndex.current }, '')
    }
    externalNavigation.current = false
    setDirty(false)
    setDestination(undefined)
    setHash(next)
  }

  function navigate(next: string) {
    if (next === hash) return
    if (dirty) setDestination({ hash: next })
    else go(next)
  }

  function keepEditing() {
    if (externalNavigation.current && location.hash !== hash) {
      const target = destination?.index
      if (target !== undefined && target !== currentIndex.current) {
        // Return to the editor's history entry without replacing the page the user backed into.
        history.go(currentIndex.current - target)
      } else {
        history.replaceState({ ...history.state, rillIndex: currentIndex.current }, '', hash)
      }
    }
    externalNavigation.current = false
    setDestination(undefined)
  }

  function discardDraft() {
    if (destination) go(destination.hash)
  }

  return { hash, dirty, setDirty, navigate, go, destination, keepEditing, discardDraft }
}

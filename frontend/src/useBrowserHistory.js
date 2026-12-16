import { useCallback, useEffect, useRef, useState } from 'react'

export default function useBrowserHistory(initialView, historyKey) {
  const initialViewRef = useRef(initialView)
  const currentViewRef = useRef(initialView)
  const indexRef = useRef(0)
  const [view, setView] = useState(initialView)
  const [canGoBack, setCanGoBack] = useState(false)

  useEffect(() => {
    const readNavigation = (state) => state?.[historyKey]
    const currentState = window.history.state || {}
    window.history.replaceState({
      ...currentState,
      [historyKey]: { index: 0, view: initialViewRef.current },
    }, '', window.location.href)

    const onPopState = (event) => {
      const navigation = readNavigation(event.state)
      if (!navigation) return

      indexRef.current = navigation.index
      currentViewRef.current = navigation.view
      setView(navigation.view)
      setCanGoBack(navigation.index > 0)
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [historyKey])

  const updateView = useCallback((nextView, replace = false) => {
    if (JSON.stringify(currentViewRef.current) === JSON.stringify(nextView)) return

    const nextIndex = replace ? indexRef.current : indexRef.current + 1
    const nextState = {
      ...(window.history.state || {}),
      [historyKey]: { index: nextIndex, view: nextView },
    }
    window.history[replace ? 'replaceState' : 'pushState'](nextState, '', window.location.href)
    indexRef.current = nextIndex
    currentViewRef.current = nextView
    setView(nextView)
    setCanGoBack(nextIndex > 0)
  }, [historyKey])

  const navigate = useCallback((nextView) => updateView(nextView), [updateView])
  const replace = useCallback((nextView) => updateView(nextView, true), [updateView])
  const goBack = useCallback(() => {
    if (indexRef.current > 0) window.history.back()
  }, [])

  return { view, navigate, replace, goBack, canGoBack }
}

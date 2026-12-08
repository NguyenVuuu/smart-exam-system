import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

interface UseSidebarStateOptions {
  collapsedStorageKey: string
  expandedGroupsStorageKey: string
  scrollStorageKey: string
  defaultExpandedGroupIds: string[]
}

function readSessionStorage(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function writeSessionStorage(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Session storage may be unavailable in restricted contexts.
  }
}

export function useSidebarState({
  collapsedStorageKey,
  expandedGroupsStorageKey,
  scrollStorageKey,
  defaultExpandedGroupIds,
}: UseSidebarStateOptions) {
  const location = useLocation()
  const navRef = useRef<HTMLElement>(null)

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    return readSessionStorage(collapsedStorageKey) === 'true'
  })

  const [mobileOpenForPath, setMobileOpenForPath] = useState<string | null>(null)
  const isMobileOpen = mobileOpenForPath === location.pathname

  const setIsMobileOpen = useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      setMobileOpenForPath((prevPath) => {
        const currentlyOpen = prevPath === location.pathname
        const nextOpen = typeof value === 'function' ? value(currentlyOpen) : value
        return nextOpen ? location.pathname : null
      })
    },
    [location.pathname],
  )

  const [expandedGroupIds, setExpandedGroupIds] = useState<string[]>(() => {
    const saved = readSessionStorage(expandedGroupsStorageKey)
    if (!saved) return defaultExpandedGroupIds
    try {
      const parsed: unknown = JSON.parse(saved)
      if (Array.isArray(parsed) && parsed.every((id) => typeof id === 'string')) {
        return parsed
      }
    } catch {
      // Ignore malformed storage values.
    }
    return defaultExpandedGroupIds
  })

  useEffect(() => {
    writeSessionStorage(collapsedStorageKey, String(isCollapsed))
  }, [collapsedStorageKey, isCollapsed])

  useEffect(() => {
    const handleToggle = () => {
      if (window.innerWidth < 1024) {
        setIsMobileOpen((prev) => !prev)
      } else {
        setIsCollapsed((prev) => !prev)
      }
    }
    window.addEventListener('toggle-sidebar', handleToggle)
    return () => window.removeEventListener('toggle-sidebar', handleToggle)
  }, [setIsMobileOpen])

  useEffect(() => {
    if (!isMobileOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMobileOpen, setIsMobileOpen])

  const toggleGroup = (groupId: string) => {
    setExpandedGroupIds((prev) => {
      const next = prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
      writeSessionStorage(expandedGroupsStorageKey, JSON.stringify(next))
      return next
    })
  }

  const restoreScroll = () => {
    if (!navRef.current) return
    const saved = readSessionStorage(scrollStorageKey)
    if (saved) navRef.current.scrollTop = Number(saved) || 0
  }

  const handleNavScroll = (e: React.UIEvent<HTMLElement>) => {
    writeSessionStorage(scrollStorageKey, String(e.currentTarget.scrollTop))
  }

  return {
    navRef,
    isCollapsed,
    isMobileOpen,
    setIsMobileOpen,
    expandedGroupIds,
    toggleGroup,
    restoreScroll,
    handleNavScroll,
  }
}

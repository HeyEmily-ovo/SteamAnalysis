import { lazy, Suspense, useState, useEffect } from 'react'
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { useSettingsStore } from '@/stores'
import { TitleBar } from './layout/TitleBar'
import { Sidebar } from './layout/Sidebar'
import { PageState } from '@/components/ui'

const LibraryPage = lazy(() => import('@/pages/Library/LibraryPage').then((module) => ({ default: module.LibraryPage })))
const PlannerPage = lazy(() => import('@/pages/Planner/PlannerPage').then((module) => ({ default: module.PlannerPage })))
const StatsPage = lazy(() => import('@/pages/Stats/StatsPage').then((module) => ({ default: module.StatsPage })))
const PersonaPage = lazy(() => import('@/pages/Persona/PersonaPage').then((module) => ({ default: module.PersonaPage })))
const SettingsPage = lazy(() => import('@/pages/Settings/SettingsPage').then((module) => ({ default: module.SettingsPage })))

function AnimatedRoutes(): JSX.Element {
  const location = useLocation()
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Navigate to="/library" replace />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/planner" element={<PlannerPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="/persona" element={<PersonaPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </AnimatePresence>
  )
}

export function App(): JSX.Element {
  const theme = useSettingsStore((s) => s.theme)
  const setProxyUrl = useSettingsStore((s) => s.setProxyUrl)
  const [isMaximized, setIsMaximized] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  // IPC 连通性自检，并以主进程实际代理状态为准同步界面。
  useEffect(() => {
    window.electronAPI?.invoke('log', 'App 已启动，IPC 正常')
    window.electronAPI?.invoke('log', `electronAPI 可用: ${!!window.electronAPI}`)

    let active = true
    window.electronAPI?.invoke('proxy:get').then((proxyUrl) => {
      if (active && typeof proxyUrl === 'string') setProxyUrl(proxyUrl)
    })

    return () => {
      active = false
    }
  }, [setProxyUrl])

  useEffect(() => {
    let active = true
    window.electronAPI?.isMaximized?.().then((maximized) => {
      if (active && typeof maximized === 'boolean') setIsMaximized(maximized)
    })
    const unsubscribe = window.electronAPI?.onMaximizeChange((maximized: boolean) => {
      setIsMaximized(maximized)
    })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <div className="relative flex h-screen overflow-hidden bg-steam-bg select-none">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <TitleBar isMaximized={isMaximized} />
            <main className="flex-1 overflow-y-auto overflow-x-hidden bg-steam-bg">
              <Suspense
                fallback={(
                  <PageState
                    type="loading"
                    title="正在打开页面"
                    description="正在准备本地档案视图。"
                  />
                )}
              >
                <AnimatedRoutes />
              </Suspense>
            </main>
          </div>
        </div>
      </HashRouter>
    </MotionConfig>
  )
}

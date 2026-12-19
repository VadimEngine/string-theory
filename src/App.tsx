import { useState, useRef, useEffect, useCallback } from 'react'
import './App.css'
import Tuner from './components/Tuner'
import Scales from './components/Scales'
import Theory from './components/Theory'
import { usePersistedState, oneOf } from './storage'
import { version } from '../package.json'

const TABS = ['tuner', 'scales', 'theory'] as const
type Tab = typeof TABS[number]

export default function App() {
  const [activeTab, setActiveTab] = usePersistedState<Tab>('st-tab', oneOf(TABS, 'tuner'))
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])

  useEffect(() => {
    if (!menuOpen) return
    function onOutside(e: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMenu()
      }
    }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [menuOpen, closeMenu])

  return (
    <div className="app">
      <header className="app-header">
        <h1>String Theory</h1>
        <div className="app-menu" ref={menuRef}>
          <button className="hamburger-btn" aria-label="Menu"
            onClick={() => setMenuOpen(v => !v)}>
            <span /><span /><span />
          </button>
          {menuOpen && (
            <div className="app-menu-dropdown">
              <div className="app-menu-item">Version {version}</div>
            </div>
          )}
        </div>
      </header>

      <main className="tab-content">
        {activeTab === 'tuner' && <Tuner />}
        <div className={`tab-panel${activeTab === 'scales' ? '' : ' hidden'}`}><Scales /></div>
        {activeTab === 'theory' && <Theory />}
      </main>

      <nav className="bottom-nav">
        <button
          className={`nav-btn${activeTab === 'tuner' ? ' active' : ''}`}
          onClick={() => setActiveTab('tuner')}
        >
          Tuner
        </button>
        <button
          className={`nav-btn${activeTab === 'scales' ? ' active' : ''}`}
          onClick={() => setActiveTab('scales')}
        >
          Scales/Chords
        </button>
        <button
          className={`nav-btn${activeTab === 'theory' ? ' active' : ''}`}
          onClick={() => setActiveTab('theory')}
        >
          Theory
        </button>
      </nav>
    </div>
  )
}

import { useState } from 'react'
import HunterStatus from './HunterStatus.jsx'
import Compete from '../Compete/Compete.jsx'
import GameGuide from './GameGuide.jsx'

// Hunter tab: everything game-side in one place — your character sheet and the
// Arena (leaderboards, leagues, achievements, shop).
export default function HunterHub() {
  const [view, setView] = useState('status')
  const [showGuide, setShowGuide] = useState(false)

  return (
    <div className="page fade-in">
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="hud-eyebrow" style={{ marginBottom: 3 }}>Hunter</div>
            <h1>{view === 'status' ? 'Status' : 'Arena'}</h1>
            <p>{view === 'status' ? 'Your rank and attributes, built from real training.' : 'Leaderboards, leagues, achievements & shop.'}</p>
          </div>
          <button
            onClick={() => setShowGuide(true)}
            style={{ background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 12px', fontSize: '0.78rem', color: 'var(--text2)', cursor: 'pointer', flexShrink: 0 }}
          >❓ How it works</button>
        </div>
      </div>

      <div className="seg" role="tablist" style={{ display: 'flex', background: 'var(--bg3)', borderRadius: 999, padding: 3, marginBottom: 20, gap: 2 }}>
        {[['status', '⚔ Status'], ['arena', '🏆 Arena']].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)} style={{
            flex: 1, padding: 9, borderRadius: 999, border: 'none', cursor: 'pointer',
            background: view === id ? 'var(--bg2)' : 'transparent',
            color: view === id ? 'var(--text)' : 'var(--text3)', fontWeight: view === id ? 700 : 500, fontSize: '0.85rem',
          }}>{label}</button>
        ))}
      </div>

      {view === 'status' ? <HunterStatus /> : <Compete />}
      {showGuide && <GameGuide onClose={() => setShowGuide(false)} />}
    </div>
  )
}

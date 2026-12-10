import { createPortal } from 'react-dom'
import { IconHome, IconChart, IconStar, IconDumbbell } from './Icons.jsx'

// Crossed-swords glyph for the Hunter tab (matches the line-icon style)
function IconSword() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14.5 17.5 3 6V3h3l11.5 11.5" /><path d="m13 19 6-6" /><path d="m16 16 4 4" /><path d="m19 21 2-2" />
      <path d="M14.5 6.5 18 3h3v3l-3.5 3.5" /><path d="m5 14 4 4" /><path d="m7 17-3 3" /><path d="m3 19 2 2" />
    </svg>
  )
}

// Side tabs flank a central elevated "Begin" power button.
const left  = [
  { id: 'dashboard', label: 'Home',  Icon: IconHome },
  { id: 'progress',  label: 'Stats', Icon: IconChart },
]
const right = [
  { id: 'recommend', label: 'Plan',  Icon: IconStar },
  { id: 'hunter',    label: 'Hunter', Icon: IconSword },
]
const allTabs = [...left, { id: 'workout', label: 'Log', Icon: IconDumbbell }, ...right]

const ActiveDot = () => (
  <span aria-hidden style={{ position: 'absolute', top: 6, right: 6, width: 10, height: 10, borderRadius: '50%', background: 'var(--yellow)', boxShadow: '0 0 8px var(--yellow)', border: '2px solid var(--bg)' }} />
)

export default function Nav({ active, onNavigate, variant = 'mobile', workoutActive = false }) {
  if (variant === 'desktop') {
    return createPortal(
      <nav className="nav-desktop">
        <div className="nav-desktop-brand">⚔ ARISE</div>
        {allTabs.map(({ id, label, Icon }) => (
          <button key={id} className={`nav-desktop-item${active === id ? ' active' : ''}`} onClick={() => onNavigate(id)} style={{ position: 'relative' }}>
            <Icon /><span>{id === 'workout' && workoutActive ? 'Log · in progress' : label}</span>
            {id === 'workout' && workoutActive && <ActiveDot />}
          </button>
        ))}
      </nav>,
      document.body
    )
  }

  const Tab = ({ id, label, Icon }) => (
    <button className={`nav-item${active === id ? ' active' : ''}`} onClick={() => onNavigate(id)}>
      <Icon /><span>{label}</span>
    </button>
  )

  return (
    <nav className="nav">
      {left.map(t => <Tab key={t.id} {...t} />)}

      {/* Central elevated power button — Begin / Log a session */}
      <button
        className={`nav-begin${active === 'workout' ? ' active' : ''}`}
        onClick={() => onNavigate('workout')}
        aria-label={workoutActive ? 'Resume workout in progress' : 'Begin workout'}
        style={{ position: 'relative' }}
      >
        <span className="nav-begin-ring" />
        <IconDumbbell />
        {workoutActive && <ActiveDot />}
      </button>

      {right.map(t => <Tab key={t.id} {...t} />)}
    </nav>
  )
}

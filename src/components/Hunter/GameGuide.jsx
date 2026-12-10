// "How it works" — one screen explaining the game systems, so XP vs coins vs
// power vs aura isn't a mystery. Shown from the Hunter tab, and once on first
// visit to Home.

import { createPortal } from 'react-dom'

const ITEMS = [
  { icon: '⭐', title: 'XP & Level', color: 'var(--green)',
    text: 'Every coin you ever earn is also XP. XP never goes down, so your level only climbs. Each level-up pays a 30-coin bonus.' },
  { icon: '🪙', title: 'Coins', color: '#f59e0b',
    text: 'Earned by training (10 + 2 per working set), new PRs (+25), lift milestones, protein check-offs (+5), weigh-ins (+2), achievements and daily quests. Spend them in Hunter → Arena → Shop on themes, titles, streak shields and mystery boxes.' },
  { icon: '⚔', title: 'Power & Rank', color: '#38bdf8',
    text: 'Your Hunter rank (E → D → C → B → A → S → SS → Monarch) comes from six attributes measured from real training: Strength, Power, Endurance, Vitality, Technique and Focus. Get stronger and train consistently to rank up. Coins can’t buy rank.' },
  { icon: '⚡', title: 'Aura', color: '#a78bfa',
    text: 'Short-term momentum. Each training day adds aura; after one free rest day, each extra rest day drains it. Home shows how much you’d lose by skipping today.' },
  { icon: '🔥', title: 'Streak & Shields', color: '#ef4444',
    text: 'Consecutive training days. A Streak Shield from the shop covers a day you can’t train, so the streak survives.' },
  { icon: '🎯', title: 'Daily Quests', color: '#22c55e',
    text: 'The System sets 3–4 quests each day from your own history: beat a previous lift, cover a lagging muscle, a finisher, sometimes a boss. Targets ease off when readiness is low and rise when you’re on a roll. They reset at midnight.' },
  { icon: '🎖️', title: 'Achievements', color: '#f472b6',
    text: 'One-time badges for streaks, volume, PRs and protein weeks. Each pays coins once.' },
]

export default function GameGuide({ onClose }) {
  // Portal to <body>: pages animate in with a transform, which would trap the
  // sheet under the bottom nav.
  return createPortal(
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 400, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div
        role="dialog" aria-label="How the game works"
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--bg2)', width: '100%', maxWidth: 480, maxHeight: '88dvh', overflowY: 'auto', borderRadius: '16px 16px 0 0', padding: '18px 16px calc(18px + env(safe-area-inset-bottom))' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h3>How the game works</h3>
          <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', color: 'var(--text2)', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
        </div>
        <p style={{ fontSize: '0.8rem', color: 'var(--text3)', marginBottom: 14 }}>Everything is calculated from what you actually log, so it can’t be gamed.</p>
        {ITEMS.map(it => (
          <div key={it.title} style={{ display: 'flex', gap: 12, padding: '10px 0', borderTop: '1px solid var(--bg3)' }}>
            <div style={{ fontSize: '1.4rem', width: 30, textAlign: 'center', flexShrink: 0 }}>{it.icon}</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: it.color, marginBottom: 2 }}>{it.title}</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text2)', lineHeight: 1.5 }}>{it.text}</div>
            </div>
          </div>
        ))}
        <button className="btn btn-primary btn-full" style={{ marginTop: 12 }} onClick={onClose}>Got it</button>
      </div>
    </div>,
    document.body
  )
}

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Footer from '../components/Footer'
import PreviewBanner from '../components/PreviewBanner'
import { api, isPreviewMode, subscribePreviewMode } from '../api'

const RIPPLE_STYLES = [
  { labelColor: 'text-secondary' },
  { labelColor: 'text-tertiary' },
  { labelColor: 'text-primary' },
  { labelColor: 'text-on-tertiary-fixed-variant' },
]

export default function HomePage() {
  const navigate = useNavigate()
  const [profileName, setProfileName] = useState('')
  const [starters, setStarters] = useState([])
  const [startersLoading, setStartersLoading] = useState(true)
  const [previewMode, setPreviewMode] = useState(() => isPreviewMode())

  useEffect(() => {
    const unsubscribe = subscribePreviewMode(setPreviewMode)
    api.getProfile()
      .then((p) => { if (p.name) setProfileName(p.name) })
      .catch(() => { })

    api.getStarters()
      .then((data) => setStarters(data.starters ?? []))
      .catch(() => { })
      .finally(() => setStartersLoading(false))
    return unsubscribe
  }, [])

  const handleStarterClick = (starterText) => {
    // Store the chosen starter and navigate; DeepDivePage will pick it up
    sessionStorage.setItem('pendingStarter', starterText)
    navigate('/deep-dive')
  }

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col">
      <main className="flex-grow pt-24 pb-12 px-6 max-w-7xl mx-auto w-full">
        {previewMode && <PreviewBanner className="mb-6" />}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* Hero Section */}
          <section className="lg:col-span-8 group relative overflow-hidden bg-surface-container-low rounded-3xl p-10 flex flex-col justify-between min-h-[520px] transition-all duration-500 hover:bg-surface-container-high">
            <div className="relative z-10">
              <h1 className="text-4xl md:text-5xl font-bold text-on-surface leading-tight tracking-tight mb-4">
                {profileName ? `Hello, ${profileName}.` : 'Hello.'}<br />
                <span className="text-primary">Ready to dive into your thoughts?</span>
              </h1>
              <p className="text-on-surface-variant text-lg max-w-md">
                Your safe harbor for reflection, growth, and quiet moments.
              </p>
            </div>

            <div className="mt-12 relative z-10 flex items-end">
              <p className="text-on-surface-variant/60 text-sm italic">
                "Be curious, be present, be otter-ly yourself."
              </p>
            </div>

            {/* Otter mascot */}
            <div className="absolute bottom-0 right-0 w-2/3 md:w-1/2 aspect-square flex items-end justify-end pointer-events-none">
              <img
                alt="Cute mascot otter"
                className="otter-float w-full h-auto object-contain transform translate-y-4 translate-x-4 transition-transform duration-700 group-hover:-translate-y-2"
                src="ollie.png"
              />
            </div>

            {/* Ambient glow */}
            <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary-container/20 rounded-full blur-[80px]" />
            <div className="absolute bottom-24 left-24 w-32 h-32 bg-secondary-container/20 rounded-full blur-[60px]" />
          </section>

          {/* Ripples Sidebar */}
          <aside className="lg:col-span-4 flex flex-col gap-4">
            <div className="flex items-center justify-between px-2">
              <h2 className="font-headline font-bold text-xl text-on-surface flex items-center gap-2">
                <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>waves</span>
                Ripples
              </h2>
              <span className="text-xs font-semibold text-outline px-2 py-1 bg-surface-container rounded-lg">
                {startersLoading ? '...' : `${starters.length} Conversation starters`}
              </span>
            </div>

            <div className="space-y-4">
              {startersLoading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="w-full bg-surface-container-lowest p-5 rounded-2xl animate-pulse h-20" />
                ))
              ) : starters.length > 0 ? (
                starters.map((text, i) => (
                  <button
                    key={i}
                    onClick={() => handleStarterClick(text)}
                    className="w-full text-left bg-surface-container-lowest p-5 rounded-2xl shadow-[0_8px_24px_rgba(47,47,44,0.04)] hover:shadow-[0_12px_32px_rgba(47,47,44,0.08)] transition-all duration-300 border border-transparent hover:border-primary-container/30 group"
                  >
                    <span className={`text-xs font-bold ${RIPPLE_STYLES[i % RIPPLE_STYLES.length].labelColor} uppercase tracking-widest mb-2 block`}>
                      Starter
                    </span>
                    <p className="text-on-surface font-medium leading-relaxed group-hover:text-primary transition-colors">
                      {text}
                    </p>
                  </button>
                ))
              ) : (
                <p className="text-sm text-on-surface-variant px-2">No starters available.</p>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Floating Action Button */}
      <div className="fixed bottom-10 right-10 z-40">
        <button
          onClick={() => { sessionStorage.setItem('pendingNewSession', '1'); navigate('/deep-dive') }}
          className="flex items-center gap-3 px-8 py-4 bg-gradient-to-br from-primary to-primary-fixed-dim text-white font-bold rounded-3xl shadow-[0_8px_24px_rgba(0,101,116,0.2)] hover:shadow-[0_12px_32px_rgba(0,101,116,0.3)] transition-all duration-300 hover:-translate-y-1 active:scale-95 group"
        >
          <span
            className="material-symbols-outlined group-hover:rotate-180 transition-transform duration-500"
            style={{ fontVariationSettings: "'FILL' 1" }}
          >
            add_circle
          </span>
          <span>New Conversation</span>
        </button>
      </div>

      <Footer />
    </div>
  )
}

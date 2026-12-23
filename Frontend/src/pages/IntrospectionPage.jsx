import { useState, useEffect } from 'react'
import Footer from '../components/Footer'
import PreviewBanner from '../components/PreviewBanner'
import { api, isPreviewMode, subscribePreviewMode } from '../api'

function formatDate(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  } catch {
    return ''
  }
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 auto-rows-[minmax(180px,auto)] gap-6">
      <div className="col-span-1 sm:col-span-2 bg-surface-container-lowest rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 bg-primary-container/40 rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 bg-surface-container-lowest rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 sm:col-span-2 row-span-2 bg-surface-container-lowest rounded-3xl min-h-[400px] animate-pulse" />
      <div className="col-span-1 sm:col-span-2 bg-surface-container rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 sm:col-span-2 bg-surface-container rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 sm:col-span-2 bg-surface-container-lowest rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 sm:col-span-2 bg-surface-container-lowest rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 sm:col-span-2 bg-surface-container rounded-3xl h-48 animate-pulse" />
      <div className="col-span-1 sm:col-span-2 bg-on-surface/10 rounded-3xl h-48 animate-pulse" />
    </div>
  )
}

function parsePersonItem(item) {
  if (!item) return null
  if (typeof item === 'object') {
    return {
      name: item.name || '',
      relationship: item.relationship || item.role || '',
      context: item.context || item.description || '',
      mentions: item.mentions || 0,
    }
  }
  const str = String(item).trim()
  if (!str) return null
  const parenMatch = str.match(/^([^(]+)\(([^)]+)\)\s*[-:]?\s*(.*)$/)
  if (parenMatch) {
    return {
      name: parenMatch[1].trim(),
      relationship: parenMatch[2].trim(),
      context: parenMatch[3].trim(),
      mentions: 0,
    }
  }
  const dashMatch = str.match(/^([^-:]+)[-:]\s*(.*)$/)
  if (dashMatch) {
    const rawName = dashMatch[1].trim()
    const rest = dashMatch[2].trim()
    const relMatch = rest.match(/^([A-Za-z\s]+)[:\-]\s*(.+)$/)
    if (relMatch) {
      return {
        name: rawName,
        relationship: relMatch[1].trim(),
        context: relMatch[2].trim(),
        mentions: 0,
      }
    }
    return {
      name: rawName,
      relationship: '',
      context: rest,
      mentions: 0,
    }
  }
  return { name: str, relationship: '', context: '', mentions: 0 }
}

export default function IntrospectionPage() {
  const [profile, setProfile] = useState({})
  const [introspection, setIntrospection] = useState({})
  const [loading, setLoading] = useState(true)
  const [regenerating, setRegenerating] = useState(false)
  const [error, setError] = useState(null)
  const [successMessage, setSuccessMessage] = useState(null)
  const [previewMode, setPreviewMode] = useState(() => isPreviewMode())

  useEffect(() => {
    const unsubscribe = subscribePreviewMode(setPreviewMode)
    Promise.all([api.getProfile(), api.getIntrospection()])
      .then(([p, i]) => {
        setProfile(p ?? {})
        setIntrospection(i ?? {})
      })
      .catch((e) => {
        console.error(e)
        setError('Could not load introspection. Is the backend running?')
      })
      .finally(() => setLoading(false))
    return unsubscribe
  }, [])

  const handleRegenerate = async () => {
    if (regenerating) return
    setRegenerating(true)
    setError(null)
    setSuccessMessage(null)
    try {
      const fresh = await api.createIntrospection()
      setIntrospection(fresh)
      setSuccessMessage(
        isPreviewMode()
          ? 'Preview self-portrait refreshed from your local browser sessions.'
          : 'Your self-portrait has been successfully regenerated and updated!'
      )
      setTimeout(() => setSuccessMessage(null), 6000)
    } catch (e) {
      console.error('Failed to regenerate introspection:', e)
      const msg = String(e?.message ?? '')
      if (e?.status === 422 || /no session summaries/i.test(msg)) {
        setError('Have a chat with Ollie first — we need at least one completed session to synthesise your introspection.')
      } else if (e?.kind === 'timeout' || /timed out|timeout|AbortError/i.test(msg)) {
        setError('Introspection synthesis is taking longer than expected on CPU. Please wait a moment and try again.')
      } else if (/ollama.*not responding|failed to fetch/i.test(msg)) {
        setError('Ollama is not responding. Please ensure Ollama is running locally.')
      } else {
        setError(msg || 'Could not regenerate introspection. Make sure the backend and Ollama are running.')
      }
    } finally {
      setRegenerating(false)
    }
  }

  const hasIntrospection = !!introspection?.generated_at
  const sessionCount = introspection?.based_on_sessions ?? 0
  const headerSubtitle = hasIntrospection
    ? `Synthesised ${formatDate(introspection.generated_at)} · drawn from ${sessionCount} recent session${sessionCount === 1 ? '' : 's'}.`
    : 'Navigating your inner tides with clarity and calm.'

  return (
    <div className="bg-surface-container-low text-on-surface min-h-screen flex flex-col">
      <main className="flex-grow pt-24 pb-12 px-6 md:px-12 max-w-7xl mx-auto w-full">
        {previewMode && <PreviewBanner className="mb-6" />}
        <header className="mb-8 md:mb-12 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-4xl md:text-5xl font-extrabold text-primary tracking-tight mb-2">
              Introspection
            </h1>
            <p className="text-on-surface-variant font-medium">{headerSubtitle}</p>
          </div>
          <button
            onClick={handleRegenerate}
            disabled={regenerating || loading}
            className="self-start md:self-auto flex items-center gap-2 px-5 py-3 bg-primary-container text-on-primary-container font-headline font-bold rounded-2xl hover:bg-primary-container/80 transition-all active:scale-95 disabled:opacity-50"
          >
            <span className={`material-symbols-outlined ${regenerating ? 'animate-spin' : ''}`}>
              {regenerating ? 'progress_activity' : 'auto_awesome'}
            </span>
            {regenerating ? 'Synthesising…' : 'Regenerate'}
          </button>
        </header>

        {error && (
          <div className="mb-6 px-4 py-3 bg-error-container text-on-error-container rounded-xl text-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-base">warning</span>
            <span className="flex-grow">{error}</span>
            <button onClick={() => setError(null)} className="material-symbols-outlined text-base hover:opacity-70">close</button>
          </div>
        )}

        {successMessage && (
          <div className="mb-6 px-4 py-3 bg-primary-container text-on-primary-container rounded-xl text-sm flex items-center gap-2 shadow-sm">
            <span className="material-symbols-outlined text-base">check_circle</span>
            <span className="flex-grow font-medium">{successMessage}</span>
            <button onClick={() => setSuccessMessage(null)} className="material-symbols-outlined text-base hover:opacity-70">close</button>
          </div>
        )}

        {loading ? (
          <SkeletonGrid />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 auto-rows-[minmax(180px,auto)] gap-6">

            {/* Profile card — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-surface-container-lowest rounded-3xl p-8 flex items-center gap-6 shadow-sm">
              <div className="relative shrink-0">
                <div className="w-24 h-24 rounded-2xl bg-primary-container flex items-center justify-center rotate-3">
                  <span className="material-symbols-outlined text-5xl text-on-primary-container" style={{ fontVariationSettings: "'FILL' 1" }}>
                    psychology
                  </span>
                </div>
                <div className="absolute -bottom-2 -right-2 bg-primary-fixed text-on-primary-fixed p-1.5 rounded-full shadow-md">
                  <span className="material-symbols-outlined text-sm" style={{ fontVariationSettings: "'FILL' 1" }}>eco</span>
                </div>
              </div>
              <div className="flex-grow min-w-0">
                <h2 className="text-3xl font-bold text-on-surface truncate">
                  {profile?.name || 'Anonymous Wayfarer'}
                </h2>
                <p className="text-on-surface-variant font-medium truncate">
                  {[profile?.occupation, profile?.location].filter(Boolean).join(' • ') || 'Fill in profile.json to personalise'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="px-3 py-1 bg-primary-container text-on-primary-container text-xs font-bold rounded-full">LOCAL</span>
                  <span className="px-3 py-1 bg-secondary-container text-on-secondary-container text-xs font-bold rounded-full">PRIVATE</span>
                  {profile?.timezone && (
                    <span className="px-3 py-1 bg-tertiary-container text-on-tertiary-container text-xs font-bold rounded-full">
                      {profile.timezone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Sessions Synthesised card — 1 col */}
            <div className="col-span-1 bg-primary-fixed text-on-primary-fixed rounded-3xl p-8 flex flex-col justify-between overflow-hidden relative">
              <div className="z-10">
                <p className="font-bold text-sm tracking-widest uppercase opacity-80">Synthesised from</p>
                <h3 className="text-7xl font-extrabold mt-2">
                  {hasIntrospection ? sessionCount : '—'}
                </h3>
                <p className="mt-2 font-medium">
                  {hasIntrospection
                    ? `session${sessionCount === 1 ? '' : 's'}`
                    : 'No data yet'}
                </p>
              </div>
              <div className="absolute -bottom-8 -right-8 w-40 h-40 bg-tertiary-container/30 rounded-full blur-[40px]" />
              <div className="z-10 mt-4">
                <span className="material-symbols-outlined text-4xl">stacks</span>
              </div>
            </div>

            {/* Current Feeling card — 1 col */}
            <div className="col-span-1 bg-surface-container-lowest rounded-3xl p-8 shadow-sm flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <span className="material-symbols-outlined text-secondary text-3xl">mood</span>
              </div>
              <div>
                <p className="text-on-surface-variant font-semibold text-xs uppercase tracking-widest">Current Feeling</p>
                {introspection?.current_feeling ? (
                  <h4 className="text-lg font-bold text-on-surface mt-2 leading-snug">
                    {introspection.current_feeling}
                  </h4>
                ) : (
                  <p className="italic opacity-50 mt-2 text-on-surface-variant">Awaiting reflection…</p>
                )}
              </div>
            </div>

            {/* Mental Health Profile card — 2 cols, 2 rows */}
            <div className="col-span-1 sm:col-span-2 row-span-2 bg-surface-container-lowest rounded-3xl overflow-hidden flex flex-col shadow-sm">
              <div className="h-40 relative overflow-hidden bg-gradient-to-br from-primary-container/40 via-secondary-container/30 to-tertiary-container/40">
                <div className="absolute -top-16 -left-16 w-64 h-64 bg-primary-container/50 rounded-full blur-[60px]" />
                <div className="absolute -bottom-24 -right-16 w-64 h-64 bg-secondary-container/50 rounded-full blur-[60px]" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="material-symbols-outlined text-7xl text-primary/40" style={{ fontVariationSettings: "'FILL' 1" }}>
                    water_drop
                  </span>
                </div>
                <div className="absolute bottom-4 left-8">
                  <span className="bg-tertiary-fixed text-on-tertiary-fixed px-4 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                    Patterns & Resilience
                  </span>
                </div>
              </div>
              <div className="p-8 flex-grow">
                <h3 className="text-2xl font-bold mb-4 text-primary">Your Inner Landscape</h3>
                {introspection?.mental_health_profile ? (
                  <p className="text-on-surface-variant leading-relaxed">
                    {introspection.mental_health_profile}
                  </p>
                ) : (
                  <p className="text-on-surface-variant italic opacity-60 leading-relaxed">
                    Your mental health profile will appear here once Ollie has synthesised a few sessions of reflection.
                  </p>
                )}
              </div>
            </div>

            {/* Current Focus — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-surface-container rounded-3xl p-8">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-primary-container/40 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary">center_focus_strong</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface">Current Focus</h3>
              </div>
              {introspection?.current_focus ? (
                <p className="text-on-surface-variant leading-relaxed">
                  {introspection.current_focus}
                </p>
              ) : (
                <p className="text-on-surface-variant italic opacity-60">
                  Nothing to focus on yet — start a conversation to surface your preoccupations.
                </p>
              )}
            </div>

            {/* Interests & Hobbies — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-surface-container rounded-3xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-secondary-container/40 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-secondary">interests</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface">Interests & Hobbies</h3>
              </div>
              {introspection?.interests_hobbies?.length ? (
                <div className="flex flex-wrap gap-2">
                  {introspection.interests_hobbies.map((item) => (
                    <span
                      key={item}
                      className="px-4 py-2 bg-secondary-container/60 text-on-secondary-container text-sm font-medium rounded-full"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-on-surface-variant italic opacity-60">No interests tracked yet.</p>
              )}
            </div>

            {/* Achievements — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-surface-container-lowest rounded-3xl p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-tertiary-container/40 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-tertiary">emoji_events</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface">Achievements</h3>
              </div>
              {introspection?.achievements?.length ? (
                <ul className="space-y-3">
                  {introspection.achievements.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="material-symbols-outlined text-tertiary text-lg mt-0.5 shrink-0" style={{ fontVariationSettings: "'FILL' 1" }}>
                        check_circle
                      </span>
                      <span className="text-on-surface-variant leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-on-surface-variant italic opacity-60">No achievements noted yet.</p>
              )}
            </div>

            {/* People — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-surface-container-lowest rounded-3xl p-8 shadow-sm">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-primary-container/40 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-primary">group</span>
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-on-surface">People in your orbit</h3>
                  <p className="text-xs text-on-surface-variant/70">The friends, family, and connections you've mentioned to Ollie</p>
                </div>
              </div>
              {introspection?.people?.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {introspection.people.map((rawItem, idx) => {
                    const person = parsePersonItem(rawItem)
                    if (!person || !person.name) return null
                    return (
                      <div
                        key={`${person.name}-${idx}`}
                        className="p-4 rounded-2xl bg-surface-container/40 border border-outline-variant/30 flex flex-col justify-between hover:bg-surface-container/60 transition-colors"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-full bg-primary-container/50 flex items-center justify-center text-primary shrink-0">
                                <span className="material-symbols-outlined text-base">person</span>
                              </div>
                              <span className="font-bold text-on-surface text-base">{person.name}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {person.relationship && (
                                <span className="px-2.5 py-0.5 bg-primary-container/70 text-on-primary-container text-xs font-semibold rounded-full">
                                  {person.relationship}
                                </span>
                              )}
                              {person.mentions > 0 && (
                                <span className="px-2 py-0.5 bg-surface-variant text-on-surface-variant text-xs rounded-full opacity-80" title="Mentions count">
                                  {person.mentions} {person.mentions === 1 ? 'mention' : 'mentions'}
                                </span>
                              )}
                            </div>
                          </div>
                          {person.context && (
                            <p className="text-sm text-on-surface-variant leading-relaxed pl-10">
                              {person.context}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-on-surface-variant italic opacity-60">No one mentioned yet. When you chat with Ollie about friends, family, or colleagues, they will appear here.</p>
              )}
            </div>

            {/* Emotional Themes — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-surface-container rounded-3xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 bg-secondary-container/40 rounded-xl flex items-center justify-center">
                  <span className="material-symbols-outlined text-secondary">waves</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface">Emotional Themes</h3>
              </div>
              {introspection?.emotional_themes?.length ? (
                <ul className="space-y-3">
                  {introspection.emotional_themes.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="material-symbols-outlined text-secondary text-lg mt-0.5 shrink-0">insights</span>
                      <span className="text-on-surface-variant leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-on-surface-variant italic opacity-60">No patterns observed yet.</p>
              )}
            </div>

            {/* Regenerate CTA — 2 cols */}
            <div className="col-span-1 sm:col-span-2 bg-on-surface text-surface rounded-3xl p-8 flex flex-col justify-between">
              <div>
                <h3 className="text-2xl font-bold mb-2">
                  {hasIntrospection ? 'Ready for a fresh synthesis?' : 'Start your first introspection'}
                </h3>
                <p className="opacity-70">
                  {hasIntrospection
                    ? 'Distil your most recent 10 sessions into a new snapshot of your inner world.'
                    : 'Once you have chatted with Ollie and ended a session, come back and synthesise your first self-portrait.'}
                </p>
              </div>
              <div className="mt-6">
                <button
                  onClick={handleRegenerate}
                  disabled={regenerating}
                  className="bg-gradient-to-br from-primary to-primary-fixed-dim text-on-primary font-bold py-3 px-8 rounded-xl active:scale-95 transition-all shadow-lg shadow-black/10 disabled:opacity-50 flex items-center gap-2"
                >
                  <span className={`material-symbols-outlined ${regenerating ? 'animate-spin' : ''}`}>
                    {regenerating ? 'progress_activity' : 'auto_awesome'}
                  </span>
                  {regenerating ? 'Synthesising…' : hasIntrospection ? 'Synthesise again' : 'Generate'}
                </button>
              </div>
            </div>

          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}

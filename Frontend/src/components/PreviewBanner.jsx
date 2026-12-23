export default function PreviewBanner({ className = '' }) {
  return (
    <div
      className={`px-4 py-2.5 bg-primary-container/35 border border-primary/20 text-on-surface rounded-xl text-xs md:text-sm flex items-center gap-2.5 ${className}`}
      role="status"
    >
      <span
        className="material-symbols-outlined text-primary text-base shrink-0"
        style={{ fontVariationSettings: "'FILL' 1" }}
      >
        info
      </span>
      <span className="leading-snug">
        <strong className="font-semibold text-primary">Preview Mode</strong> — Full AI reflection with Ollie runs locally via FastAPI + Ollama. Showing interactive preview.
      </span>
    </div>
  )
}

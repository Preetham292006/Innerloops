import Footer from '../components/Footer'

export default function PlaceholderPage({ title }) {
  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col">
      <main className="flex-grow pt-24 pb-12 px-6 max-w-7xl mx-auto w-full flex items-center justify-center">
        <div className="text-center">
          <div className="w-24 h-24 rounded-full bg-primary-container/30 mx-auto mb-8 flex items-center justify-center">
            <span className="material-symbols-outlined text-primary text-4xl">waves</span>
          </div>
          <h1 className="text-4xl font-bold text-on-surface mb-4">{title}</h1>
          <p className="text-on-surface-variant text-lg">This page is floating in from the horizon...</p>
        </div>
      </main>
      <Footer />
    </div>
  )
}

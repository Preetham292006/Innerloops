export default function Footer() {
  return (
    <footer className="w-full py-12 mt-auto bg-surface-container-low transition-colors duration-300">
      <div className="flex flex-col md:flex-row justify-between items-center px-12 space-y-4 md:space-y-0 max-w-7xl mx-auto">
        <div className="text-lg font-bold text-on-surface font-body tracking-wide">
          Innerloops
        </div>
        <p className="text-on-surface/50 text-sm font-body text-center md:text-left">
          © 2026 Innerloops. Floating with Serene Harbor.
        </p>
        <div className="flex items-center gap-8 text-on-surface/50 text-sm font-body">
          <a href="#" className="hover:text-primary transition-colors">Privacy</a>
          <a href="#" className="hover:text-primary transition-colors">Terms</a>
          <a href="#" className="hover:text-primary transition-colors">Support</a>
        </div>
      </div>
    </footer>
  )
}

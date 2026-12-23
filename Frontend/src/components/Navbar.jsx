import { NavLink } from 'react-router-dom'

export default function Navbar() {
  return (
    <nav className="fixed top-0 w-full z-50 innerloop-glass shadow-sm transition-colors duration-300">
      <div className="grid grid-cols-3 items-center px-8 h-16 max-w-7xl mx-auto">
        <NavLink to="/" className="flex items-center gap-2 text-2xl font-bold text-primary font-headline tracking-tight justify-self-start">
          <img src="/ollie-icon.png" alt="Ollie" className="h-12 w-12 object-contain" />
          Innerlooop
        </NavLink>

        <div className="hidden md:flex items-center space-x-8 font-headline font-semibold tracking-tight justify-self-center">
          <NavLink
            to="/deep-dive"
            className={({ isActive }) =>
              isActive
                ? 'text-primary border-b-2 border-primary pb-1'
                : 'text-on-surface/60 hover:text-primary transition-all'
            }
          >
            Conversations
          </NavLink>
          <NavLink
            to="/introspection"
            className={({ isActive }) =>
              isActive
                ? 'text-primary border-b-2 border-primary pb-1'
                : 'text-on-surface/60 hover:text-primary transition-all'
            }
          >
            Introspection
          </NavLink>
        </div>
      </div>
    </nav>
  )
}

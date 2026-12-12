/**
 * File overview
 * Purpose: Keep customer navigation and logout reachable on every app screen.
 * Responsibilities: Render a fixed mobile navigation bar, identify the current destination and
 *   preserve the current screen when login or logout requires authentication.
 * Connections: App mounts this bar inside BrowserRouter; loginNavigation preserves destinations.
 *   Protected pages and the backend validate the account behind the stored token.
 */

// --- Imports and the customer destinations shared by all pages. ---
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ROUTES } from '../routes/paths'
import { getLoginDestination, getLoginUrl } from '../routes/loginNavigation'

const destinations = [
    { path: ROUTES.FLEET, label: 'Veicoli' },
    { path: ROUTES.DASHBOARD, label: 'Noleggio' },
    { path: ROUTES.PROFILE, label: 'Profilo' },
]

export default function AppNavigation() {
    const location = useLocation()
    const navigate = useNavigate()
    const token = localStorage.getItem('token')
    const returnTo = location.pathname === ROUTES.LOGIN
        ? getLoginDestination(location.search, location.state)
        : location.pathname
    const loginUrl = getLoginUrl(returnTo)
    const itemClass = 'flex min-h-11 flex-1 items-center justify-center rounded-xl px-1 text-sm font-semibold'

    // --- Logout: clear local credentials and keep the destination for the next sign-in. ---
    const handleLogout = () => {
        localStorage.removeItem('token')
        navigate(loginUrl, { replace: true })
    }

    return (
        <nav
            aria-label='Navigazione principale'
            className='app-navigation fixed inset-x-0 bottom-0 z-50 flex items-stretch gap-1 border-t border-slate-200 bg-white px-2 pt-2 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]'
        >
            {/* Page destinations: the fleet link also identifies its vehicle-detail pages. */}
            {destinations.map((destination) => (
                <NavLink
                    key={destination.path}
                    to={destination.path}
                    className={({ isActive }) => `${itemClass} ${isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                    {destination.label}
                </NavLink>
            ))}

            {/* Session action: provide logout on authenticated screens and contextual login otherwise. */}
            {token ? (
                <button type='button' onClick={handleLogout} className={`${itemClass} text-red-600 hover:bg-red-50`}>
                    Esci
                </button>
            ) : (
                <NavLink
                    to={loginUrl}
                    className={`${itemClass} ${location.pathname === ROUTES.LOGIN ? 'bg-blue-50 text-blue-700' : 'text-blue-600 hover:bg-blue-50'}`}
                >
                    Accedi
                </NavLink>
            )}
        </nav>
    )
}

/**
 * File overview
 * Purpose: Define the client-side page routes for EcoFleet.
 * Responsibilities: Create BrowserRouter, redirect the home URL to the fleet and map route constants
 *   to page components and mount the persistent customer navigation with safe-area spacing.
 * Connections: main.tsx renders App; routes/paths supplies URLs; Login, Dashboard, Fleet,
 *   VehicleDetails and Profile supply page content; AppNavigation supplies the shared fixed bar.
 */

// --- Imports and cross-module dependencies ---
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import { ROUTES } from './routes/paths'
import Fleet from './pages/Fleet'
import VehicleDetails from './pages/VehicleDetails'
import Profile from './pages/Profile'
import AppNavigation from './components/AppNavigation'

// --- Application router: resolve browser URLs to the page components below. ---
function App() {
  return (
    <BrowserRouter>
      <div className='app-content bg-slate-50'>
        {/* Route matching: JSX braces pass shared paths to the router. */}
        <Routes>
          <Route path={ROUTES.HOME} element={<Navigate to={ROUTES.FLEET} replace />} />
          {/* Page routes: connect shared URL constants to the corresponding components. */}
          <Route path={ROUTES.LOGIN} element={<Login />} />
          <Route path={ROUTES.DASHBOARD} element={<Dashboard />} />
          <Route path={ROUTES.FLEET} element={<Fleet />} />
          <Route path={ROUTES.VEHICLE_DETAILS} element={<VehicleDetails />} />
          <Route path={ROUTES.PROFILE} element={<Profile />} />
        </Routes>
        <AppNavigation />
      </div>
    </BrowserRouter>
  )
}

export default App

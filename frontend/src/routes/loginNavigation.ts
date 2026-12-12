/**
 * File overview
 * Purpose: Preserve the intended app destination while the customer signs in again.
 * Responsibilities: Build reloadable login URLs, accept supported internal destinations and
 *   retain compatibility with vehicle IDs passed by earlier router-state navigation.
 * Connections: AppNavigation and protected pages build login URLs; Login resolves the destination.
 */

// --- Imports and shared page paths. ---
import { generatePath, matchPath } from 'react-router-dom'
import { ROUTES } from './paths'

// --- Login URLs: store the requested destination in the address so a reload can recover it. ---
export function getLoginUrl(returnTo: string): string {
    const query = new URLSearchParams({ returnTo })
    return `${ROUTES.LOGIN}?${query.toString()}`
}

// --- Destination resolution: accept supported pages and validate vehicle identifiers. ---
export function getLoginDestination(search: string, state: unknown): string {
    const returnTo = new URLSearchParams(search).get('returnTo')
    if (returnTo === ROUTES.FLEET || returnTo === ROUTES.DASHBOARD || returnTo === ROUTES.PROFILE) {
        return returnTo
    }

    const vehicleRoute = returnTo ? matchPath(ROUTES.VEHICLE_DETAILS, returnTo) : null
    const vehicleId = Number(vehicleRoute?.params.seriale)
    if (vehicleRoute && Number.isSafeInteger(vehicleId) && vehicleId > 0) {
        return generatePath(ROUTES.VEHICLE_DETAILS, { seriale: String(vehicleId) })
    }

    // Older history entries can still carry the selected vehicle through router state.
    if (typeof state === 'object' && state !== null && 'vehicleId' in state) {
        const previousVehicleId = state.vehicleId
        if (typeof previousVehicleId === 'number' && Number.isSafeInteger(previousVehicleId) && previousVehicleId > 0) {
            return generatePath(ROUTES.VEHICLE_DETAILS, { seriale: String(previousVehicleId) })
        }
    }

    return ROUTES.FLEET
}

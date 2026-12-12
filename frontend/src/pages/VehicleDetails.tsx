/**
 * File overview
 * Purpose: Display vehicle details and start an authenticated rental from the selected vehicle.
 * Responsibilities: Load details when the URL changes, cancel obsolete detail requests, show
 *   pricing and availability, preserve the selected vehicle through login and handle rental
 *   submission progress and feedback.
 * Connections: App registers the dynamic route; Fleet generates vehicle-specific links;
 *   routes/paths supplies navigation paths; config/api supplies the API base URL; types/fleet
 *   describes the fleet response; the rentals router resolves the pickup location, and Dashboard
 *   displays the rental after a successful start. loginNavigation preserves the detail URL through
 *   authentication; AppNavigation provides the shared menu and logout.
 */

//---Imports and navigation dependencies ---
import {Link, useLocation, useNavigate, useParams} from 'react-router-dom'
import {ROUTES} from '../routes/paths'
import { getLoginUrl } from '../routes/loginNavigation'
import { useEffect, useState } from 'react'
import { API_BASE_URL } from '../config/api'
import type { Vehicle } from '../types/fleet'

export default function VehicleDetails(){
    //--- route data: extract the vehicle identifier from the current URL.---
    const {seriale} =useParams()//useParams returns an object with URL's parameters 
    const location = useLocation()

    // --- request state: store vehicle details, loading progress and user feedback. --- 
    // -Vehicle here stores a single vehicle, null means we dont have data yet, diff from Fleet
    const [vehicle, setVehicle] = useState<Vehicle | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState('')

    // --- Rental state: track submission progress and feedback. ---
    const navigate=useNavigate()
    const [isStarting, setIsStarting] = useState(false)
    const [startError, setStartError] =useState('')

    //---vehicle details: load details whenever the URL identifier changes. ---
    useEffect(()=> {
        const controller = new AbortController()

        const fetchVehicle = async() => {
            //--- reset section: clear the previous result before loading another vehicle ---
            setIsLoading(true)
            setError('')
            setVehicle(null)

            try{
                const response = await fetch(
                    `${API_BASE_URL}/api/fleet/vehicles/${seriale}`,// -${seriale} the identifier becomes part of the address of the request to the backend
                    {signal: controller.signal},
                )

                if (controller.signal.aborted) return

                //---HTTP feedback: distinguish an unknown vehicle from other failures ---
                if(response.status === 404){
                    setError('Veicolo non trovato.')
                    return
                }

                if (!response.ok){
                    throw new Error('Unable to load vehicle details')
                }

                const data: Vehicle = await response.json()

                if(!controller.signal.aborted){
                    setVehicle(data)
                }
            }catch{
                //---error feedback: ignore cancellation and report request failures.---
                if(!controller.signal.aborted){
                    setError('Impossibile caricare il veicolo. Riprovare più tardi.')
                }
            }finally{
                if(!controller.signal.aborted){
                    setIsLoading(false)
                }
            }
        }

        fetchVehicle()

        //--- cleanup: cancel the request when the identifier changes or the page unmounts. ---
        return () => controller.abort()
    }, [seriale]) // -[seriale] react repeats the effect if the vehicle changes in the URL. the cleanup ends the previous request

    // --- Rental start: preserve the vehicle through login and open the active rental after success. ---
    const handleStartRental=async() => {
        if(!vehicle || isStarting) return

        const token = localStorage.getItem('token')
        if (!token){
            navigate(getLoginUrl(location.pathname))
            return
        }

        setIsStarting(true)
        setStartError('')

        try{
            const response = await fetch(`${API_BASE_URL}/api/rentals/start`,{
                method: 'POST',
                headers:{
                    Authorization: `Bearer ${token}`,
                    'Content-type': 'application/json',
                },
                body: JSON.stringify({veicolo: vehicle.serialeveicolo}),
            })

            // Preserve the selected vehicle when an expired session requires a new login.
            if(response.status===401){
                localStorage.removeItem('token')
                navigate(getLoginUrl(location.pathname))
                return
            }

            //display the backend's business-rule message when the start is rejected.
            if(!response.ok){
                const data: {detail?: unknown} = await response.json()
                setStartError(
                    typeof data.detail === 'string'
                        ? data.detail
                        : 'Impossibile avviare il noleggio.',
                )
                return
            }

            navigate(ROUTES.DASHBOARD)
        }catch{
            //A lost response can follow a successfull start, so check history before retrying
            setStartError('Esito da verificare. Controlla i tuoi noleggi prima di riprovare.')
        }finally{
            setIsStarting(false)
        }
    }

    // --- Page rendering: show navigation, request feedback and the loaded vehicle details. ---
    return(
        <main className='app-page bg-slate-50 p-6'>
            <Link
                to={ROUTES.FLEET}
                className='mb-6 inline-block text-blue-600'
            >
                ← Veicoli disponibili
            </Link>

            <h1 className='text-2xl font-bold text-slate-800'>
                Dettagli veicolo
            </h1>

            <p className='mt-2 text-slate-500'>
                Veicolo #{seriale}
            </p>

            {/*request feedback: show loading progress or an acessible error message */}
            {isLoading && (
                <p className='mt-6 text-slate-500'>
                    Caricamento dettagli...
                </p>
            )}

            {error && (
                <p role='alert' className='mt-6 text-red-600'>
                    {error}
                </p>
            )}

            {/*vehicle details: render the result only after only after a succesfull request */}
            {!isLoading && !error && vehicle && (//vehicle && (...) enables to read properities such as vehicle.marca only if vehicle contains an object
                <article className='mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm'>
                    <h2 className='text-xl font-semibold text-slate-800'>
                        {vehicle.marca} {vehicle.modello}
                    </h2>

                    <p className='mt-2 text-slate-600'>
                        Targa: {vehicle.targa ?? 'Non disponibile'}
                    </p>

                    <p className='mt-2 text-slate-600'>
                        Stato: {vehicle.statooperativo}
                    </p>

                    <p className='mt-2 text-slate-600'>
                        Chilometraggio: {vehicle.kmtotali.toLocaleString('it-IT')} km
                    </p>

                    {/*price formatting: convert the API string for currency display. */}
                    <p className='mt-4 font-semibold text-blue-600'>
                        {Number(vehicle.costoorario).toLocaleString('it-IT', {
                            style: 'currency',
                            currency: 'EUR',
                        })}/ora
                    </p>

                    {/* Rental action: show the unlock fee and prevent repeated clicks while waiting. */}
                    <p className='mt-4 text-sm text-slate-600'>
                        Sblocco 1 € e utilizzo conteggiato al minuto iniziato.
                    </p>
                    <button
                        type='button'
                        onClick={handleStartRental}
                        disabled={isStarting || vehicle.statooperativo !== 'Disponibile'}
                        className='mt-3 w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50'
                    >
                        {isStarting ? 'Avvio in corso...' : 'Avvia noleggio'}
                    </button>

                    {/* Start feedback: preserve vehicle details and provide access to rental history. */}
                    {startError && (
                        <p role='alert' className='mt-3 text-red-600'>
                            {startError}{' '}
                            <Link to={ROUTES.DASHBOARD} className='underline'>
                                Controlla i tuoi noleggi
                            </Link>
                        </p>
                    )}
                </article>
            )}
        </main>
    )
}

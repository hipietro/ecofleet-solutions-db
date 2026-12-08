/**
 * File overview
 * Purpose: Display the active customer rental and submit its station return.
 * Responsibilities: Read the token, fetch personal rentals, display the active journey, render
 *   rental status, start/end timestamps, final costs and nested vehicle information, and expose
 *   logout, navigation and station/access-point selection for the active rental. Cancel stale
 *   point requests, match free operational points to the active vehicle connector, collect demo
 *   mileage and refresh history after the backend confirms completion.
 * Connections: Uses config/api, routes/paths and types/fleet; calls the backend rentals router
 *   for history and current battery data, calls fleet station and access-point endpoints,
 *   and links to Login, Fleet and Profile.
 */

// --- Imports and cross-module dependencies ---
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Rental, ChargingStation, ChargingAccessPoint } from '../types/fleet'
import {ROUTES} from '../routes/paths'
import { API_BASE_URL } from '../config/api'

// --- Page state and navigation: read the stored token and prepare the history request. ---
export default function Dashboard() {
  const navigate = useNavigate()
  const token = localStorage.getItem('token')

  const [rentals, setRentals] = useState<Rental[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  // --- Return-station selection: store stations, selection and request feedback. ---
  const [returnStations, setReturnStations] = useState<ChargingStation[] | null>(null)
  const [selectedStation, setSelectedStation] = useState('')
  const [isLoadingStations, setIsLoadingStations] = useState(false)
  const [stationsError, setStationsError] = useState('')

  // --- Access-point state: null marks a list that has not finished loading. ---
  const [accessPoints, setAccessPoints] = useState<ChargingAccessPoint[] | null>(null)
  const [selectedPoint, setSelectedPoint] = useState('')
  const [pointsError, setPointsError] = useState('')

  // --- Completion state: collect demo mileage, prevent duplicate submissions and refresh history. ---
  const [kmDriven, setKmDriven] = useState('0')
  const [isStopping, setIsStopping] = useState(false)
  const [stopError, setStopError] = useState('')
  const [stopMessage, setStopMessage] = useState('')
  const [rentalsRefresh, setRentalsRefresh] = useState(0)

  // --- Rental effect: reload authenticated rentals after session changes or completion. ---
  useEffect(() => {
    // --- Missing-session branch: return to login before making a protected API request. ---
    if (!token) {
      navigate(ROUTES.LOGIN)
      return
    }

    const fetchRentals = async () => {
      setIsLoading(true)
      setError('')
      try {
        // --- Authenticated request: send the stored bearer token to the rental-history endpoint. ---
        const response = await fetch(`${API_BASE_URL}/api/rentals/me`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        })

        // --- Expired or rejected session: clear local credentials and return to login. ---
        if (response.status === 401) {
          localStorage.removeItem('token')
          navigate(ROUTES.LOGIN)
          return
        }

        if (!response.ok) {
          throw new Error('Impossibile recuperare i noleggi')
        }

        // --- Successful response: store the typed history for the JSX card list. ---
        const data: Rental[] = await response.json()
        setRentals(data)
      // --- Failure feedback: display an Error message and always finish the loading state. ---
      } catch (err) {
        if (err instanceof Error) {
          setError(err.message)
        }
      } finally {
        setIsLoading(false)
      }
    }

    fetchRentals()
  }, [token, navigate, rentalsRefresh])

  // --- Station request: load stations when the customer opens the return selector. ---
  const loadReturnStations = async () => {
    if (isLoadingStations) return

    setIsLoadingStations(true)
    setStationsError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/fleet/stations`)
      if (!response.ok) {
        throw new Error('Impossibile caricare le stazioni.')
      }

      const data: ChargingStation[] = await response.json()
      setReturnStations(data)
    } catch {
      setStationsError('Impossibile caricare le stazioni. Riprova.')
    } finally {
      setIsLoadingStations(false)
    }
  }

  // --- Access-point effect: load the selected station and cancel obsolete requests. ---
  useEffect(() => {
    if (!selectedStation) return
    const controller = new AbortController()

    const fetchAccessPoints = async () => {
      try {
        const response = await fetch(
          `${API_BASE_URL}/api/fleet/stations/${selectedStation}/access-points`,
          { signal: controller.signal },
        )
        if (!response.ok) throw new Error('Unable to load access points')

        const data: ChargingAccessPoint[] = await response.json()
        if (!controller.signal.aborted) setAccessPoints(data)
      } catch {
        if (!controller.signal.aborted) {
          setPointsError('Impossibile caricare i punti. Seleziona nuovamente la stazione per riprovare.')
        }
      }
    }

    fetchAccessPoints()
    return () => controller.abort()
  }, [selectedStation])

  // --- Return candidates: match free operational points to the active vehicle's connector ---
  const activeRental = rentals.find((rental)=> rental.stato === 'attivo')
  const requiredConnector = activeRental?.veicolo_dettagli?.tipo_connettore

  const freePoints = (accessPoints ?? []).filter(
    (point) => point.stato_occupazione==='libero'
      && point.operativo===true
      && point.tipoconnettore===requiredConnector,
  )
  // --- Rental completion: submit the selected point and refresh server-owned history after success. ---
  const handleStopRental = async (rentalId: number) => {
    if (isStopping || stopMessage) return
    if (!token) {
      navigate(ROUTES.LOGIN)
      return
    }

    const point = freePoints.find((item) => String(item.numeropunto) === selectedPoint)
    if (!point) {
      setStopError('Scegli un punto di riconsegna libero.')
      return
    }

    setIsStopping(true)
    setStopError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/rentals/stop`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          codicenoleggio: rentalId,
          hubfine: point.codicehub,
          stazionefine: point.numerostazione,
          puntofine: point.numeropunto,
          km_percorsi: Number(kmDriven),
        }),
      })

      // Expired sessions return to login without treating the request as a confirmed completion.
      if (response.status === 401) {
        localStorage.removeItem('token')
        navigate(ROUTES.LOGIN)
        return
      }

      const data: { detail?: unknown; messaggio?: string } = await response.json()
      if (!response.ok) {
        setStopError(
          typeof data.detail === 'string'
            ? data.detail
            : 'Impossibile terminare il noleggio.',
        )
        return
      }

      // Preserve the confirmation while the existing history effect reloads totals and timestamps.
      setStopMessage(data.messaggio ?? 'Noleggio terminato.')
      setRentalsRefresh((value) => value + 1)
    } catch {
      // A lost response can follow a committed completion; check server history before retrying.
      setStopError('Esito da verificare. Ricarica la pagina per controllare il noleggio prima di riprovare.')
    } finally {
      setIsStopping(false)
    }
  }

  // --- Logout action: remove local credentials and navigate using the shared login path. ---
  const handleLogout = () => {
    localStorage.removeItem('token')
    navigate(ROUTES.LOGIN)
  }

  // --- Render guard: hide protected page content while the missing-token redirect is scheduled. ---
  if (!token) return null

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      
      {/* Header: identify the application and invoke the token-clearing logout handler. */}
      <header className="bg-blue-600 text-white p-4 shadow-md flex justify-between items-center sticky top-0 z-10">
        <h1 className="text-xl font-bold">EcoFleet</h1>
        <button 
          onClick={handleLogout}
          className="text-sm bg-blue-700 hover:bg-blue-800 px-3 py-1 rounded-full transition-colors"
        >
          Esci
        </button>
      </header>

      {/* Active-rental content: request feedback, empty state and current journey controls. */}
      <main className="flex-1 p-4 pb-24">
        <h2 className="text-2xl font-semibold text-slate-800 mb-4">Noleggio Attivo</h2>

        {/* Loading section: keep progress feedback visible while the history request is pending. */}
        {isLoading && (
          <div className="text-center py-8 text-slate-500">
            Caricamento noleggi in corso...
          </div>
        )}

        {/* Error section: display the request failure stored by the effect. */}
        {error && (
          <div className="p-4 bg-red-50 text-red-600 rounded-xl mb-4 text-sm">
            {error}
          </div>
        )}

        {/* Completion confirmation: keep the server message visible while history reloads. */}
        {stopMessage && (
          <p role='status' className='mb-4 rounded-xl bg-green-50 p-4 text-green-800'>
            {stopMessage}
          </p>
        )}

        {/* Empty section: explain that the customer has no active rental. */}
        {!isLoading && !error && !activeRental && (
          <div className="bg-white p-6 rounded-2xl border-2 border-dashed border-slate-200 text-center text-slate-500">
            Nessun noleggio attivo al momento. <br/> Apri Veicoli per avviare una corsa.
          </div>
        )}

        {/* Active-rental card: render current vehicle details and return controls. */}
        {!isLoading && !error && rentals
          .filter((rental) => rental.stato === 'attivo')
          .map((rental) => (
          <div key={rental.codicenoleggio} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 mb-4">
            <div className="flex justify-between items-start mb-2">
              <div>
                <h3 className="font-bold text-slate-800">
                  {rental.veicolo_dettagli?.marca} {rental.veicolo_dettagli?.modello}
                </h3>
                <p className="text-sm text-slate-500">Targa: {rental.veicolo_dettagli?.targa ?? '—'}</p>
              </div>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                rental.stato === 'attivo'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-slate-100 text-slate-600'
              }`}>
                {rental.stato.toUpperCase()}
              </span>
            </div>

            {/* Rental metadata: show full timestamps and distinguish final costs from active rentals */}
            <div className="mt-3 pt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
              <p>
                Inizio: {new Date(rental.dataorainizio).toLocaleString('it-IT')}
              </p>
              
              {/*completion timestamp: active rentals have no end date yet. */}
              {rental.dataorafine && (
                <p className='mt-1'>
                  Fine: {new Date(rental.dataorafine).toLocaleString('it-IT')}
                </p>
              )}

              {/*final price: preserve zero amounts and handle missing values explicitily */}
              <p className='mt-2 font-semibold text-slate-800'>
                Costo totale: {rental.costo_totale != null ? Number(rental.costo_totale).toLocaleString('it-IT', {style: 'currency', currency: 'EUR',})
                  :rental.stato==='attivo'
                  ?'Calcolato al termine del noleggio'
                  :'Non disponibile'
                }
              </p>

              {/* Current battery: this value describes the vehicle now, not its historical charge. */}
              <p className="mt-2 text-xs text-slate-500">
                Batteria attuale: {
                  rental.veicolo_dettagli?.livello_batteria != null
                    ? `${rental.veicolo_dettagli.livello_batteria}%`
                    : 'Non disponibile'
                }
              </p>
          
            </div>

            {/* Return selection: choose a station and a free operational point for the active rental. */}
            {rental.stato === 'attivo' && (
              <fieldset disabled={isStopping || Boolean(stopMessage)} className='mt-4 border-t border-slate-100 pt-4'>
                <button
                  type='button'
                  onClick={loadReturnStations}
                  disabled={isLoadingStations}
                  className='rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50'
                >
                  {isLoadingStations ? 'Caricamento stazioni...' : 'Scegli stazione di riconsegna'}
                </button>

                {stationsError && (
                  <p role='alert' className='mt-3 text-red-600'>{stationsError}</p>
                )}

                {returnStations && (
                  <div className='mt-3'>
                    <label htmlFor='return-station' className='block font-medium text-slate-700'>
                      Stazione di riconsegna
                    </label>
                    <select
                      id='return-station'
                      value={selectedStation}
                      onChange={(event) => {
                        setSelectedStation(event.target.value)
                        setSelectedPoint('')
                        setAccessPoints(null)
                        setPointsError('')
                      }}
                      className='mt-2 w-full rounded-xl border border-slate-300 bg-white p-3'
                    >
                      <option value=''>Scegli una stazione</option>
                      {returnStations.map((station) => (
                        <option
                          key={`${station.codicehub}/${station.numerostazione}`}
                          value={`${station.codicehub}/${station.numerostazione}`}
                        >
                          {station.citta} — {station.nome ?? `Stazione ${station.numerostazione}`}
                        </option>
                      ))}
                    </select>
                    {returnStations.length === 0 && (
                      <p className='mt-2 text-slate-500'>Nessuna stazione trovata.</p>
                    )}

                    {/* Access-point selection: show loading, request errors and free operational points. */}
                    {selectedStation && (
                      <div className='mt-4'>
                        {pointsError && (
                          <p role='alert' className='text-red-600'>{pointsError}</p>
                        )}
                        {accessPoints === null && !pointsError && (
                          <p className='text-slate-500'>Caricamento punti...</p>
                        )}
                        {accessPoints !== null && (
                          <>
                            <label htmlFor='return-point' className='block font-medium text-slate-700'>
                              Punto di riconsegna
                            </label>
                            <select
                              id='return-point'
                              value={selectedPoint}
                              onChange={(event) => setSelectedPoint(event.target.value)}
                              disabled={freePoints.length === 0}
                              className='mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 disabled:opacity-50'
                            >
                              <option value=''>Scegli un punto libero</option>
                              {freePoints.map((point) => (
                                <option key={point.numeropunto} value={point.numeropunto}>
                                  Punto {point.numeropunto}
                                </option>
                              ))}
                            </select>
                            {freePoints.length === 0 && (
                              <p className='mt-2 text-slate-500'>
                                Nessun punto libero, operativo e compatibile in questa stazione.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {/* Completion form: collect demo mileage and send the rental represented by this card. */}
                    <form
                      className='mt-4'
                      onSubmit={(event) => {
                        event.preventDefault()
                        handleStopRental(rental.codicenoleggio)
                      }}
                    >
                      <label htmlFor='return-km' className='block font-medium text-slate-700'>
                        Chilometri percorsi (demo)
                      </label>
                      <input
                        id='return-km'
                        type='number'
                        min='0'
                        step='1'
                        required
                        value={kmDriven}
                        onChange={(event) => setKmDriven(event.target.value)}
                        className='mt-2 w-full rounded-xl border border-slate-300 p-3'
                      />
                      <button
                        type='submit'
                        disabled={!selectedPoint}
                        className='mt-3 w-full rounded-xl bg-red-600 px-4 py-3 font-semibold text-white disabled:opacity-50'
                      >
                        {isStopping ? 'Chiusura in corso...' : 'Termina noleggio'}
                      </button>
                      {stopError && (
                        <p role='alert' className='mt-3 text-red-600'>{stopError}</p>
                      )}
                    </form>
                  </div>
                )}
              </fieldset>
            )}
          </div>
        ))}
      </main>

      {/* Bottom navigation: open Fleet or Profile and identify the active-rental page. */}
      <nav className="fixed bottom-0 w-full bg-white border-t border-slate-200 p-3 pb-safe flex justify-around items-center shadow-[0_-2px_10px_rgba(0,0,0,0.05)] z-10">
        <button
          onClick={()=>navigate(ROUTES.FLEET)}
          className="flex flex-col items-center p-2 text-slate-400 hover:text-blue-600 transition-colors">
          <span className="text-2xl mb-1">🚙</span>
          <span className="text-[10px] font-semibold">Veicoli</span>
        </button>
        
        <button className="flex flex-col items-center p-2 text-blue-600">
          <span className="text-2xl mb-1">🚗</span>
          <span className="text-[10px] font-semibold">Noleggio</span>
        </button>
        
        <button
          onClick={()=>navigate(ROUTES.PROFILE)}
          className="flex flex-col items-center p-2 text-slate-400 hover:text-blue-600 transition-colors"
          >
            <span className="text-2xl mb-1">👤</span>
            <span className="text-[10px] font-semibold">Profilo</span>
        </button>
      </nav>

    </div>
  )
}

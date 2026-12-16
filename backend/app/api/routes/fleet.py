# File overview
# Purpose: Expose public vehicle, charging-station and access-point endpoints.
# Responsibilities: Filter vehicles, retrieve rates, connector types and current parking details,
#   list stations and expose recorded slot occupancy and technical operability.
# Connections: Uses schemas/fleet and db/connection; the React Fleet page consumes the
#   available-vehicle list and VehicleDetails consumes the individual vehicle response. Station
#   locations come from migration 002; migrations 003 and 004 supply occupancy and operability.
#   Vehicle parking details join PosizioneParcheggio with the assigned station when present.

# --- Imports and module dependencies ---
from typing import List
from fastapi import APIRouter, HTTPException
from backend.app.db.connection import get_db_connection
from backend.app.schemas import fleet as schemas

# --- Router collected by app/main.py; decorators below attach the public API paths ---
router = APIRouter()


# --- Build a parameterized vehicle query and apply the optional status and brand filters. ---
@router.get("/api/fleet/vehicles", response_model=List[schemas.VehicleResponse], tags=["Fleet"])
def list_vehicles(stato: str |None=None, marca:str|None=None):
    """retrieve vehicles from the fleet
    supports query parameters for filtering (ex. ?stato=Disponibile&marca=BMW)"""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            #base query
            # Use the existing database function because hourly rates belong to vehicle subtype rows.
            query="""
                SELECT serialeveicolo, marca, modello, targa, statooperativo, kmtotali,
                       get_costo_orario_veicolo(serialeveicolo) AS costoorario,
                       get_tipo_connettore_veicolo(serialeveicolo) AS tipo_connettore
                FROM Veicolo 
                WHERE 1=1
            """
            params=[]

            #dynamic filtering based on query parameters
            if stato:
                query+=" AND statooperativo = %s "
                params.append(stato)
            if marca:
                query+=" AND marca = %s "
                params.append(marca)

            query+="ORDER BY serialeveicolo ASC;"

            # Bind filter values separately from SQL text to avoid treating user input as SQL.
            cur.execute(query, tuple(params))
            veicoli=cur.fetchall()
            return veicoli


# --- Read one vehicle and its subtype-specific hourly rate, or return HTTP 404. ---
@router.get("/api/fleet/vehicles/{seriale}", response_model=schemas.VehicleDetailResponse, tags=["Fleet"])
def get_vehicle_by_id(seriale: int):
    """Retrieve detailed information for a specific vehicle by its serial number."""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT v.serialeveicolo, v.marca, v.modello, v.targa,
                       v.statooperativo, v.kmtotali,
                       get_costo_orario_veicolo(v.serialeveicolo) AS costoorario,
                       get_tipo_connettore_veicolo(v.serialeveicolo) AS tipo_connettore,
                       CASE WHEN p.veicolo IS NULL THEN NULL ELSE
                           jsonb_build_object(
                               'tipo_luogo', p.tipo_luogo,
                               'codicehub', p.codicehub,
                               'numerostazione', p.numerostazione,
                               'numeropunto', p.numeropunto,
                               'nome_stazione', s.nome,
                               'indirizzo_stazione', s.indirizzo,
                               'latitudine', COALESCE(p.latitudine, s.latitudine),
                               'longitudine', COALESCE(p.longitudine, s.longitudine)
                           )
                       END AS posizione_parcheggio
                FROM Veicolo AS v
                LEFT JOIN PosizioneParcheggio AS p
                    ON p.veicolo = v.serialeveicolo
                LEFT JOIN StazioneRicarica AS s
                    ON s.codicehub = p.codicehub
                    AND s.numerostazione = p.numerostazione
                WHERE v.serialeveicolo = %s;
            """, (seriale,))
            
            # Distinguish an unknown vehicle from a successful detail response.
            veicolo = cur.fetchone()
            
            if not veicolo:
                raise HTTPException(status_code=404, detail="Veicolo non trovato.")
            
            return veicolo


#stations listing: combine each station's location with its hub's city---
@router.get(
    "/api/fleet/stations",
    response_model=List[schemas.ChargingStationResponse],
    tags=["Fleet"],
)
def list_stations():
    """return charging stations ordered by their composite identifier."""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            #the city belongs to the hub, but the station coordinates and address belong to the stations table
            cur.execute("""
                SELECT
                    s.codicehub,
                    s.numerostazione,
                    h.citta,
                    s.nome,
                    s.indirizzo,
                    s.latitudine,
                    s.longitudine
                FROM StazioneRicarica AS s
                JOIN HubLogistico AS h
                    ON h.codicehub = s.codicehub
                ORDER BY s.codicehub, s.numerostazione;
            """)

            return cur.fetchall()

#access points: list the recorded occupancy of one station's slots.---
@router.get(
    "/api/fleet/stations/{codicehub}/{numerostazione}/access-points",
    response_model=List[schemas.ChargingAccessPointResponse],
    tags=["Fleet"],
)
def list_access_points(codicehub: int, numerostazione: int):
    """return a station's access points, or reject an unknown station."""
    with get_db_connection() as conn:
        with conn.cursor() as cur:
            #check the station separately so a missing station returns HTTP 404.
            cur.execute(
                """
                SELECT 1 FROM StazioneRicarica
                WHERE codicehub = %s AND numerostazione = %s;
                """,
                (codicehub, numerostazione),
            )

            if cur.fetchone() is None:
                raise HTTPException(status_code=404, detail="Stazione non trovata.")

            #derive occupancy without interpreting unverified points as free.
            #Keep empty slots in the result and read assignments from the parking table.
            cur.execute(
                """
                SELECT
                    p.codicehub,
                    p.numerostazione,
                    p.numeropunto,
                    p.tipoconnettore,
                    pos.veicolo,
                    p.operativo,
                    CASE
                        WHEN pos.veicolo IS NOT NULL THEN 'occupato'
                        WHEN p.occupazione_verificata THEN 'libero'
                        ELSE 'non_verificato'
                    END AS stato_occupazione
                FROM PuntoAccesso AS p
                LEFT JOIN PosizioneParcheggio AS pos
                    ON pos.codicehub = p.codicehub
                    AND pos.numerostazione = p.numerostazione
                    AND pos.numeropunto = p.numeropunto
                WHERE p.codicehub = %s AND p.numerostazione = %s
                ORDER BY p.numeropunto;
                """,
                (codicehub, numerostazione),
            )

            return cur.fetchall()

/**
 * File overview
 * Purpose: Describe vehicle, rental, charging-station and access-point payloads used by React pages.
 * Responsibilities: Give compile-time types to API data, including nullable details and Decimal
 *   values serialized as strings, vehicle connector requirements and unknown slot conditions.
 * Connections: Mirrors backend/app/schemas/fleet.py and rentals.py; Fleet, VehicleDetails and
 *   Dashboard consume these interfaces.
 */

// --- Vehicle contract: fields returned by fleet endpoints and nested in rental-history records. ---
export interface Vehicle {
    serialeveicolo: number;
    targa: string | null;
    modello: string;
    marca: string;
    // --- Operational details and price; the backend serializes Decimal values as strings. ---
    statooperativo: string;
    kmtotali: number;
    costoorario: string;
    livello_batteria: number | null;
    tipo_connettore: string | null;
}

// --- Rental-history contract: link a rental to its vehicle details and lifecycle timestamps. ---
export interface Rental {
    codicenoleggio: number;
    veicolo: number;
    veicolo_dettagli: Vehicle | null;
    dataorainizio: string;
    dataorafine: string | null;
    costo_totale: string | null;
    stato: 'attivo' | 'completato';
}

// --- Charging-station contract: location data returned by the public fleet endpoint. ---
export interface ChargingStation {
    codicehub: number;
    numerostazione: number;
    citta: string;
    nome: string | null;
    indirizzo: string | null;
    latitudine: number | null;
    longitudine: number | null;
}

// --- Access-point contract: preserve unknown occupancy and technical operability. ---
export interface ChargingAccessPoint {
    codicehub: number;
    numerostazione: number;
    numeropunto: number;
    tipoconnettore: string;
    veicolo: number | null;
    stato_occupazione: 'non_verificato' | 'libero' | 'occupato';
    operativo: boolean | null;
}

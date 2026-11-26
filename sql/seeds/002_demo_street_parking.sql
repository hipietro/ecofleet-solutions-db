-- File overview
-- Purpose: Create a dedicated demonstration electric car parked on the street.
-- Responsibilities: Add an independent demo vehicle and a fictional parking position.
-- Connections: Run after migration 008. Uses the vehicle/battery triggers and the current
--   parking table. Complements the station fixture in 001_demo_station_inventory.sql.
-- Development-only seed: the recorded coordinates are fictional and do not verify legal parking.

BEGIN;

DO $$
DECLARE
    demo_veicolo INTEGER;
BEGIN
    -- Create the demo vehicle and capture its generated serial number.
    INSERT INTO Veicolo (marca, modello, targa, statooperativo, kmtotali)
    VALUES ('DEMO', 'Elettrica DEMO Strada', 'DEMO-EC02', 'Disponibile', 0)
    RETURNING serialeveicolo INTO demo_veicolo;

    -- Add the electric-car details; the existing trigger creates its battery.
    INSERT INTO AutoElettrica (veicolo, autonomiakm, capacitabatteriakwh, costoorario)
    VALUES (demo_veicolo, 200, 50, 12);

    -- Record a fictional street position with no charging-point reference.
    INSERT INTO PosizioneParcheggio (veicolo, latitudine, longitudine)
    VALUES (demo_veicolo, 40.850100, 14.260100);
END;
$$;

COMMIT;

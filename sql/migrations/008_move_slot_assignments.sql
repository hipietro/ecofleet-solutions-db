-- File overview
-- Purpose: Move existing station assignments to the current parking location table.
-- Responsibilities: Preserve every recorded assignment and remove the previous vehicle column
--   from PuntoAccesso after the transfer succeeds.
-- Connections: Follows migration 007. The fleet slot query and DEMO seed use PosizioneParcheggio
--   for vehicle assignments and PuntoAccesso for connector and slot status data.
-- Apply once per database after migration 007, together with the updated readers and writers.

BEGIN;

-- Prevent slot changes while their assignments are being moved.
LOCK TABLE PuntoAccesso IN ACCESS EXCLUSIVE MODE;

-- Copy each existing vehicle assignment to the parking table.
INSERT INTO PosizioneParcheggio (veicolo, codicehub, numerostazione, numeropunto)
SELECT veicolo, codicehub, numerostazione, numeropunto
FROM PuntoAccesso
WHERE veicolo IS NOT NULL;

-- Remove the old assignment column after the transfer succeeds.
ALTER TABLE PuntoAccesso DROP COLUMN veicolo;

COMMIT;

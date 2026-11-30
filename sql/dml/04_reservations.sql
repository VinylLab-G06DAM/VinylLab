-- VinylLab · DML · 04 reservations (dummy test data)
-- Same records as ddbb/reservations_ddbb.json. Requires 01_users and 03_services data.

INSERT INTO reservations (id, client_id, service_id, reservation_date, starts_at, ends_at, status, notes) VALUES
    (1, 1, 1, '2026-12-04', '10:00', '11:00', 'CONFIRMED', 'Dos discos con polvo acumulado.'),
    (2, 2, 2, '2026-12-04', '11:30', '13:00', 'PENDING', 'Llevara el tocadiscos a la tienda.'),
    (3, 3, 4, '2026-12-04', '16:00', '16:45', 'PENDING', NULL),
    (4, 1, 6, '2026-12-05', '11:00', '12:00', 'CONFIRMED', NULL),
    (5, 2, 1, '2026-11-12', '10:00', '11:00', 'COMPLETED', 'Servicio completado.'),
    (6, 3, 5, '2026-11-12', '16:00', '18:00', 'CANCELLED', 'Cancelada por la clienta.'),
    (7, 1, 1, '2026-12-04', '13:00', '14:00', 'CONFIRMED', NULL)
ON CONFLICT (id) DO NOTHING;

-- Keep SERIAL in sync after inserting explicit IDs.
SELECT setval(pg_get_serial_sequence('reservations', 'id'), (SELECT COALESCE(MAX(id), 1) FROM reservations));

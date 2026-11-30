-- VinylLab · DML · 03 services (dummy test data)
-- Same records as ddbb/services_ddbb.json. Durations match the seed reservations.

INSERT INTO services (id, name, description, price, duration_minutes, is_active) VALUES
    (1, 'Limpieza de vinilos',    'Limpieza profunda por ultrasonidos de hasta 5 discos.', 15.00,  60, TRUE),
    (2, 'Revisión de tocadiscos', 'Ajuste de brazo, cápsula y velocidad.',                 35.00,  90, TRUE),
    (3, 'Digitalización exprés',  'Servicio retirado (inactivo).',                          10.00,  30, FALSE),
    (4, 'Sesión de escucha',      'Cabina de escucha con asesoramiento.',                    8.00,  45, TRUE),
    (5, 'Sesión de grabación',    'Grabación en estudio con técnico.',                      60.00, 120, TRUE),
    (6, 'Tasación de colección',  'Valoración de discos para venta o seguro.',              20.00,  60, TRUE)
ON CONFLICT (id) DO NOTHING;

-- Keep SERIAL in sync after inserting explicit IDs.
SELECT setval(pg_get_serial_sequence('services', 'id'), (SELECT COALESCE(MAX(id), 1) FROM services));

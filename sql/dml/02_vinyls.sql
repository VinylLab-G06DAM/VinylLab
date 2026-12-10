-- VinylLab · DML · 02 vinyls (dummy test data)
-- Same records as ddbb/vinyls_ddbb.json.

INSERT INTO vinyls (id, name, author, price, is_active, genre, release_year, cover_url, stock, description, label,
                    rental_price, rental_days, rental_available) VALUES
    (1, 'Kind of Blue',           'Miles Davis',     29.99, TRUE,  'Jazz',       1959, 'https://example.com/covers/kind-of-blue.jpg', 5, 'Modal jazz landmark, 180 g reissue.',           'Columbia',      5.00, 7, TRUE),
    (2, 'Abbey Road',             'The Beatles',     34.50, TRUE,  'Rock',       1969, 'https://example.com/covers/abbey-road.jpg',   0, 'Sold out — still listed in the mobile catalog.', 'Apple Records', 6.00, 7, TRUE),
    (3, 'Random Access Memories', 'Daft Punk',       39.00, TRUE,  'Electronic', 2013, NULL,                                          3, NULL,                                            'Columbia',      7.00, 7, TRUE),
    (4, 'Thriller',               'Michael Jackson', 27.00, FALSE, 'Pop',        1982, NULL,                                          2, 'Inactive: hidden from the mobile catalog.',      'Epic',          4.00, 7, FALSE)
ON CONFLICT (id) DO NOTHING;

-- Keep SERIAL in sync after inserting explicit IDs.
SELECT setval(pg_get_serial_sequence('vinyls', 'id'), (SELECT COALESCE(MAX(id), 1) FROM vinyls));

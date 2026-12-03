-- VinylLab · DML · 01 users (dummy test data)
-- Same records as ddbb/users_ddbb.json. Password for every seed user: password123

INSERT INTO users (id, name, email, phone, avatar, is_active, password_hash) VALUES
    (1, 'Ana Lopez',   'ana@vinyllab.com',    '600111222', 'https://example.com/ana.png', TRUE,
     '67fca81ceb13a727328f17f466af76bc$f53388e56512f2b31159b84dd30560ae34869c1e8c12f6536cade6ec08ecdb8d'),
    (2, 'Carlos Ruiz', 'carlos@vinyllab.com', '600333444', NULL,                          TRUE,
     '7ed5fccc66f064130795d9d84cf77778$b04db1956222608968fe9d621f23c660a8157d675b54c4f9b16b878feb65a81f'),
    (3, 'Lucia Martin', 'lucia@vinyllab.com',  '600555666', NULL,                          TRUE,
     '890668f41ec363306466d0d532f84af2$7166831b6dd627fd5c4e7f5e079456831e4fde18ac314a00eba1d898d5f6c68e')
ON CONFLICT (id) DO NOTHING;

-- Keep SERIAL in sync after inserting explicit IDs.
SELECT setval(pg_get_serial_sequence('users', 'id'), (SELECT COALESCE(MAX(id), 1) FROM users));

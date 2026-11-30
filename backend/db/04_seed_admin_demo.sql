-- backend/db/04_seed_admin_demo.sql
-- Cont demonstrativ de Administrator pentru RentCam
-- Folosește același hash bcrypt ca utilizatorii demo din 02_seed.sql (parola: 'parola123')

INSERT INTO `utilizatori` (`nume_complet`, `nume_companie`, `email`, `telefon`, `parola_hash`, `rol`, `creat_la`)
VALUES (
    'Admin RentCam',
    'RentCam Administration',
    'admin@administrator.ro',
    '+40 722 000 000',
    '$2b$10$wE/qM2Oiq383jGskN4W.3ONmNnUu7wLgL7F1hO97g2gK1pA4XyP4S',
    'admin',
    NOW()
)
ON DUPLICATE KEY UPDATE
    `nume_complet` = 'Admin RentCam',
    `nume_companie` = 'RentCam Administration',
    `rol` = 'admin',
    `parola_hash` = '$2b$10$wE/qM2Oiq383jGskN4W.3ONmNnUu7wLgL7F1hO97g2gK1pA4XyP4S';

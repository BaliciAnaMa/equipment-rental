-- backend/db/04_seed_admin_demo.sql
-- Păstrează un singur administrator principal: admin@rentcam.ro
-- Elimină eventualul cont duplicat admin@administrator.ro dacă există.

DELETE FROM `utilizatori` WHERE `email` = 'admin@administrator.ro';

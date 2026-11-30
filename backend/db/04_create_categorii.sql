-- backend/db/04_create_categorii.sql
-- Creare tabel categorii pentru gestiune din panoul de administrare

CREATE TABLE IF NOT EXISTS `categorii` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `nume` VARCHAR(100) NOT NULL UNIQUE,
    `slug` VARCHAR(100) NOT NULL UNIQUE,
    `descriere` TEXT NULL,
    `creat_la` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `categorii` (`nume`, `slug`, `descriere`)
SELECT DISTINCT `categorie`, LOWER(REPLACE(`categorie`, ' ', '-')), CONCAT('Echipamente din categoria ', `categorie`)
FROM `echipamente`
WHERE `categorie` IS NOT NULL AND `categorie` != '';

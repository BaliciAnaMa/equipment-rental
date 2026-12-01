-- backend/db/05_p04_features.sql
-- Adăugare tabele și coloane pentru unități fizice, alocări predare/retur, poze daună în S3 și notificări

SET NAMES utf8mb4;

-- 1. Extindere tabela rezervari cu taxa_intarziere și poze_dauna
ALTER TABLE `rezervari`
  ADD COLUMN `taxa_intarziere` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN `garantie_retinuta` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN `garantie_rambursata` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN `poze_dauna` JSON NULL COMMENT 'Array JSON de URL-uri S3 pentru fotografii de daună/primire';

-- 2. Tabela unitati_fizice conform D-002 (număr serie, cod inventar, stare, accesorii)
CREATE TABLE IF NOT EXISTS `unitati_fizice` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `echipament_id` INT NOT NULL,
    `cod_inventar` VARCHAR(50) NOT NULL UNIQUE,
    `numar_serie` VARCHAR(100) NOT NULL,
    `status` ENUM('disponibil', 'in_chirie', 'mentenanta', 'scos_din_uz') NOT NULL DEFAULT 'disponibil',
    `stare_echipament` VARCHAR(100) NOT NULL DEFAULT 'Excelentă / Fără defecte',
    `kit_accesorii` JSON NULL COMMENT 'Lista de componente/accesorii obligatorii din kit',
    `observatii` TEXT NULL,
    `creat_la` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_unitati_echipament` FOREIGN KEY (`echipament_id`) REFERENCES `echipamente` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX `idx_unitati_status` (`echipament_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabela alocari_unitati_rezervare (asocierea tranzacțională a unităților fizice la predare)
CREATE TABLE IF NOT EXISTS `alocari_unitati_rezervare` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `rezervare_id` INT NOT NULL,
    `articol_rezervare_id` INT NULL,
    `unitate_fizica_id` INT NOT NULL,
    `status_alocare` ENUM('predat', 'returnat_ok', 'returnat_dauna', 'in_intarziere') NOT NULL DEFAULT 'predat',
    `data_predare_reala` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `data_retur_reala` TIMESTAMP NULL,
    `observatii_retur` TEXT NULL,
    `poze_dauna` JSON NULL,
    CONSTRAINT `fk_alocari_rezervare` FOREIGN KEY (`rezervare_id`) REFERENCES `rezervari` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_alocari_unitate` FOREIGN KEY (`unitate_fizica_id`) REFERENCES `unitati_fizice` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    INDEX `idx_alocari_rezervare` (`rezervare_id`),
    INDEX `idx_alocari_unitate` (`unitate_fizica_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tabela rapoarte_dauna (detalii incident, poze S3 și sumă reținută)
CREATE TABLE IF NOT EXISTS `rapoarte_dauna` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `rezervare_id` INT NOT NULL,
    `unitate_fizica_id` INT NULL,
    `operator_id` INT NOT NULL,
    `tip_dauna` VARCHAR(100) NOT NULL,
    `descriere` TEXT NOT NULL,
    `suma_retinuta` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    `poze_urls` JSON NOT NULL COMMENT 'JSON array cu { url, thumbnailUrl, key } din S3',
    `creat_la` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT `fk_daune_rezervare` FOREIGN KEY (`rezervare_id`) REFERENCES `rezervari` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_daune_operator` FOREIGN KEY (`operator_id`) REFERENCES `utilizatori` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tabela notificari (istoric e-mailuri și notificări în aplicație)
CREATE TABLE IF NOT EXISTS `notificari` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `utilizator_id` INT NOT NULL,
    `rezervare_id` INT NULL,
    `tip` VARCHAR(50) NOT NULL,
    `titlu` VARCHAR(255) NOT NULL,
    `mesaj` TEXT NOT NULL,
    `citit` TINYINT(1) NOT NULL DEFAULT 0,
    `creat_la` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_notificari_utilizator` (`utilizator_id`),
    INDEX `idx_notificari_rezervare` (`rezervare_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

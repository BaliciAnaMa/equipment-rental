-- backend/db/03_add_mentenanta_status.sql
-- Adăugare opțiune 'mentenanta' la coloana status din tabela echipamente

ALTER TABLE `echipamente` 
  MODIFY COLUMN `status` ENUM('disponibil', 'mentenanta', 'indisponibil') NOT NULL DEFAULT 'disponibil';

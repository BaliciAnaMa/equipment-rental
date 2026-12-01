-- backend/db/07_add_blacklist_ridicat_la.sql
-- Adaugă coloana blacklist_ridicat_la pentru a permite scoaterea din Blacklist inclusiv după sancțiuni automate

ALTER TABLE `utilizatori`
  ADD COLUMN `blacklist_ridicat_la` DATETIME NULL AFTER `motiv_blacklist`;

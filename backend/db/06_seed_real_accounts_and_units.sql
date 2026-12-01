-- backend/db/06_seed_real_accounts_and_units.sql
-- Seed complet conturi reale și 32+ unități fizice împărțite pe 10 echipamente
-- Parole bcrypt: 'parola123' ($2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2)

SET NAMES utf8mb4;

-- 1. Utilizatori reali conform cerințelor:
-- 1 Admin: admin@rentcam.ro
-- 2 Operatori: andrei.popescu@rentcam.ro, elena.ionescu@rentcam.ro
-- 3 Clienți reali: mihai.vlaicu@gmail.com, ioana.marinescu@yahoo.com, radu.dumitrescu@studio-video.ro
INSERT INTO `utilizatori` (`nume_complet`, `nume_companie`, `email`, `telefon`, `parola_hash`, `rol`, `aprobat`, `creat_la`)
VALUES
('Admin RentCam General', 'RentCam Studio SRL', 'admin@rentcam.ro', '+40 722 000 333', '$2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2', 'admin', 1, NOW()),
('Andrei Popescu', 'RentCam Dispatch', 'andrei.popescu@rentcam.ro', '+40 722 111 222', '$2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2', 'operator', 1, NOW()),
('Elena Ionescu', 'RentCam Dispatch', 'elena.ionescu@rentcam.ro', '+40 722 333 444', '$2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2', 'operator', 1, NOW()),
('Mihai Vlaicu', 'Vlaicu Film House', 'mihai.vlaicu@gmail.com', '+40 744 555 666', '$2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2', 'client', 1, NOW()),
('Ioana Marinescu', 'Marinescu Photography', 'ioana.marinescu@yahoo.com', '+40 755 777 888', '$2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2', 'client', 1, NOW()),
('Radu Dumitrescu', 'Studio Video Pro SRL', 'radu.dumitrescu@studio-video.ro', '+40 766 999 000', '$2a$10$VsLF7HAFtH.LOz7HlNgs0.wiBQXdLBHdJ7F8ZclGTtFybKUF.W0b2', 'client', 1, NOW())
ON DUPLICATE KEY UPDATE
  `nume_complet` = VALUES(`nume_complet`),
  `rol` = VALUES(`rol`),
  `aprobat` = VALUES(`aprobat`),
  `parola_hash` = VALUES(`parola_hash`);

-- Asigurăm că cele 10 echipamente au stoc_total configurat la nivelul numărului de unități fizice (total 34 unități)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 1; -- Sony FX3 (3)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 2; -- Canon R5 C (3)
UPDATE `echipamente` SET `stoc_total` = 4, `stoc_disponibil` = 4 WHERE `id` = 3; -- Sony 24-70 (4)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 4; -- Canon 50 (3)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 5; -- Aputure 300d (3)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 6; -- RODEcaster (3)
UPDATE `echipamente` SET `stoc_total` = 5, `stoc_disponibil` = 5 WHERE `id` = 7; -- Shure SM7B (5)
UPDATE `echipamente` SET `stoc_total` = 4, `stoc_disponibil` = 4 WHERE `id` = 8; -- DJI Mic 2 (4)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 9; -- Kit Cinema (3)
UPDATE `echipamente` SET `stoc_total` = 3, `stoc_disponibil` = 3 WHERE `id` = 10; -- Kit Podcast (3)

-- 2. Populare cele 34 unități fizice distincte (minim 32 cerute) pe cele 10 echipamente
DELETE FROM `unitati_fizice`;

INSERT INTO `unitati_fizice` (`echipament_id`, `cod_inventar`, `numar_serie`, `status`, `stare_echipament`, `kit_accesorii`, `observatii`)
VALUES
-- Echipament 1: Sony FX3 Cinema Line (3 unități)
(1, 'RC-CAM-001', 'SN-FX3-7729101', 'disponibil', 'Excelentă / Fără defecte', '["Corp Sony FX3", "Mâner audio XLR", "2x Acumulator NP-FZ100", "Încărcător dublu", "Capac corp"]', 'Inspectat recent, senzor curățat.'),
(1, 'RC-CAM-002', 'SN-FX3-7729102', 'disponibil', 'Excelentă / Fără defecte', '["Corp Sony FX3", "Mâner audio XLR", "2x Acumulator NP-FZ100", "Încărcător dublu", "Capac corp"]', 'Gata de predare.'),
(1, 'RC-CAM-003', 'SN-FX3-7729103', 'mentenanta', 'Zgârieturi superficiale grip', '["Corp Sony FX3", "Mâner audio XLR", "2x Acumulator NP-FZ100", "Încărcător dublu"]', 'În verificare tehnică senzor.'),

-- Echipament 2: Canon EOS R5 C Cinema (3 unități)
(2, 'RC-CAM-004', 'SN-R5C-8810201', 'disponibil', 'Excelentă / Fără defecte', '["Corp Canon R5 C", "3x Baterii LP-E6NH", "Încărcător LC-E6E", "Curea umăr", "Capac montură"]', 'Ventilator curățat.'),
(2, 'RC-CAM-005', 'SN-R5C-8810202', 'disponibil', 'Excelentă / Fără defecte', '["Corp Canon R5 C", "3x Baterii LP-E6NH", "Încărcător LC-E6E", "Capac montură"]', 'Firmware 1.0.8 actualizat.'),
(2, 'RC-CAM-006', 'SN-R5C-8810203', 'in_chirie', 'Bună', '["Corp Canon R5 C", "3x Baterii LP-E6NH", "Încărcător", "Capac montură"]', 'Alocat în chirie activă.'),

-- Echipament 3: Sony FE 24-70mm f/2.8 GM II (4 unități)
(3, 'RC-LNS-001', 'SN-GM2470-449101', 'disponibil', 'Excelentă / Impecabil', '["Obiectiv Sony 24-70 GM II", "Parasolar ALC-SH168", "Capace față/spate", "Husă transport"]', 'Filtru protecție UV montat.'),
(3, 'RC-LNS-002', 'SN-GM2470-449102', 'disponibil', 'Excelentă / Impecabil', '["Obiectiv Sony 24-70 GM II", "Parasolar ALC-SH168", "Capace față/spate", "Husă transport"]', 'Stare optică impecabilă.'),
(3, 'RC-LNS-003', 'SN-GM2470-449103', 'disponibil', 'Excelentă', '["Obiectiv Sony 24-70 GM II", "Parasolar ALC-SH168", "Capace față/spate"]', 'Pregătit pentru predare.'),
(3, 'RC-LNS-004', 'SN-GM2470-449104', 'in_chirie', 'Bună', '["Obiectiv Sony 24-70 GM II", "Parasolar ALC-SH168", "Capace față/spate"]', 'Alocat în chirie activă.'),

-- Echipament 4: Canon RF 50mm f/1.2L USM (3 unități)
(4, 'RC-LNS-005', 'SN-RF50-332901', 'disponibil', 'Excelentă / Fără defecte', '["Obiectiv Canon RF 50mm", "Parasolar ES-83", "Capace față/spate", "Husă catifea"]', 'Optică curată.'),
(4, 'RC-LNS-006', 'SN-RF50-332902', 'disponibil', 'Excelentă / Fără defecte', '["Obiectiv Canon RF 50mm", "Parasolar ES-83", "Capace față/spate"]', 'Gata de predare.'),
(4, 'RC-LNS-007', 'SN-RF50-332903', 'mentenanta', 'Urme de uzură pe parasolar', '["Obiectiv Canon RF 50mm", "Capace față/spate"]', 'Parasolar în înlocuire.'),

-- Echipament 5: Aputure Light Storm LS 300d II (3 unități)
(5, 'RC-LGT-001', 'SN-AP300-112001', 'disponibil', 'Excelentă', '["Lampă LED LS 300d II", "Control Box", "Cablu conexiune lampă", "Cablu rețea", "Reflector 55°", "Geantă pe roți"]', 'Testat funcțional 100%.'),
(5, 'RC-LGT-002', 'SN-AP300-112002', 'disponibil', 'Excelentă', '["Lampă LED LS 300d II", "Control Box", "Cablu conexiune lampă", "Cablu rețea", "Reflector 55°", "Geantă pe roți"]', 'Verificat balast.'),
(5, 'RC-LGT-003', 'SN-AP300-112003', 'disponibil', 'Bună', '["Lampă LED LS 300d II", "Control Box", "Cablu conexiune lampă", "Cablu rețea", "Reflector 55°"]', 'Gata de predare.'),

-- Echipament 6: RODEcaster Pro II Production Studio (3 unități)
(6, 'RC-AUD-001', 'SN-RODE-99101', 'disponibil', 'Excelentă / Impecabil', '["Consolă RODEcaster Pro II", "Alimentator USB-C", "Cablu USB-C la USB-C", "Cutie originală"]', 'Firmware actualizat.'),
(6, 'RC-AUD-002', 'SN-RODE-99102', 'disponibil', 'Excelentă', '["Consolă RODEcaster Pro II", "Alimentator USB-C", "Cablu USB-C"]', 'Echipament pregătit.'),
(6, 'RC-AUD-003', 'SN-RODE-99103', 'disponibil', 'Excelentă', '["Consolă RODEcaster Pro II", "Alimentator USB-C", "Cablu USB-C"]', 'Card microSD formatat.'),

-- Echipament 7: Shure SM7B Vocal Microphone (5 unități)
(7, 'RC-MIC-001', 'SN-SM7B-55101', 'disponibil', 'Excelentă', '["Microfon Shure SM7B", "Filtru pop standard", "Filtru pop gros (A7WS)", "Plăcuță montură"]', 'Testat pe voce.'),
(7, 'RC-MIC-002', 'SN-SM7B-55102', 'disponibil', 'Excelentă', '["Microfon Shure SM7B", "Filtru pop standard", "Plăcuță montură"]', 'Capsulă intactă.'),
(7, 'RC-MIC-003', 'SN-SM7B-55103', 'disponibil', 'Excelentă', '["Microfon Shure SM7B", "Filtru pop standard", "Plăcuță montură"]', 'Verificat la ghișeu.'),
(7, 'RC-MIC-004', 'SN-SM7B-55104', 'disponibil', 'Excelentă', '["Microfon Shure SM7B", "Filtru pop standard", "Plăcuță montură"]', 'Impecabil.'),
(7, 'RC-MIC-005', 'SN-SM7B-55105', 'disponibil', 'Excelentă', '["Microfon Shure SM7B", "Filtru pop standard", "Plăcuță montură"]', 'Gata de închiriere.'),

-- Echipament 8: DJI Mic 2 Wireless Dual Kit (4 unități)
(8, 'RC-DJI-001', 'SN-DJIM2-77101', 'disponibil', 'Excelentă / Complet', '["Carcasă încărcare", "1x Receptor RX", "2x Transmițător TX", "2x Windscreen blană", "Adaptor USB-C", "Adaptor Lightning", "Cablu TRS 3.5mm", "Husă transport"]', 'Baterii 100%.'),
(8, 'RC-DJI-002', 'SN-DJIM2-77102', 'disponibil', 'Excelentă / Complet', '["Carcasă încărcare", "1x Receptor RX", "2x Transmițător TX", "2x Windscreen blană", "Adaptor USB-C", "Adaptor Lightning", "Cablu TRS 3.5mm"]', 'Împerechere verificată.'),
(8, 'RC-DJI-003', 'SN-DJIM2-77103', 'disponibil', 'Excelentă / Complet', '["Carcasă încărcare", "1x Receptor RX", "2x Transmițător TX", "2x Windscreen blană", "Adaptor USB-C", "Cablu TRS"]', 'Kit complet.'),
(8, 'RC-DJI-004', 'SN-DJIM2-77104', 'in_chirie', 'Bună', '["Carcasă încărcare", "1x Receptor RX", "2x Transmițător TX", "2x Windscreen", "Adaptor USB-C"]', 'Alocat în chirie activă.'),

-- Echipament 9: Kit Cinema Solo Operator (3 unități)
(9, 'RC-KIT-001', 'SN-KITC-101', 'disponibil', 'Excelentă', '["Corp Sony FX3", "Obiectiv Sony 24-70 GM II", "4x Baterii NP-FZ100", "Card SD V90 128GB", "Geantă video rigidă"]', 'Kit complet solo shooter.'),
(9, 'RC-KIT-002', 'SN-KITC-102', 'disponibil', 'Excelentă', '["Corp Sony FX3", "Obiectiv Sony 24-70 GM II", "4x Baterii NP-FZ100", "Card SD V90 128GB", "Geantă video rigidă"]', 'Gata de filmare.'),
(9, 'RC-KIT-003', 'SN-KITC-103', 'disponibil', 'Excelentă', '["Corp Sony FX3", "Obiectiv Sony 24-70 GM II", "4x Baterii NP-FZ100", "Card SD V90 128GB"]', 'Verificat tehnic.'),

-- Echipament 10: Kit Podcast Complet 2 Persoane (3 unități)
(10, 'RC-KIT-004', 'SN-KITP-201', 'disponibil', 'Excelentă', '["Consolă RODEcaster Pro II", "2x Shure SM7B", "2x Cabluri XLR 3m", "2x Brațe articulate birou", "2x Căști monitorizare Audio-Technica"]', 'Kit podcast complet studio.'),
(10, 'RC-KIT-005', 'SN-KITP-202', 'disponibil', 'Excelentă', '["Consolă RODEcaster Pro II", "2x Shure SM7B", "2x Cabluri XLR 3m", "2x Brațe birou", "2x Căști"]', 'Verificat sunet broadcast.'),
(10, 'RC-KIT-006', 'SN-KITP-203', 'disponibil', 'Excelentă', '["Consolă RODEcaster Pro II", "2x Shure SM7B", "2x Cabluri XLR 3m", "2x Căști"]', 'Gata de închiriere.');

-- 3. Asigurăm rezervări reale în diverse stări (viitoare, în derulare, returnată parțial, întârziată)
-- Rezervare 1: Viitoare ('confirmata') pentru Mihai Vlaicu (caută id după email)
INSERT INTO `rezervari` (`id`, `cod_rezervare`, `utilizator_id`, `data_ridicare`, `data_predare`, `observatii`, `total_chirie`, `total_garantie`, `status`, `creat_la`)
SELECT 101, 'RC-2026-101', u.id, DATE_ADD(CURDATE(), INTERVAL 2 DAY), DATE_ADD(CURDATE(), INTERVAL 5 DAY), 'Rezervare viitoare confirmată pentru producție documentar.', 1050.00, 2500.00, 'confirmata', NOW()
FROM `utilizatori` u WHERE u.email = 'mihai.vlaicu@gmail.com'
ON DUPLICATE KEY UPDATE `status` = 'confirmata';

-- Rezervare 2: În derulare ('predata') pentru Ioana Marinescu
INSERT INTO `rezervari` (`id`, `cod_rezervare`, `utilizator_id`, `data_ridicare`, `data_predare`, `observatii`, `total_chirie`, `total_garantie`, `status`, `creat_la`)
SELECT 102, 'RC-2026-102', u.id, DATE_SUB(CURDATE(), INTERVAL 1 DAY), DATE_ADD(CURDATE(), INTERVAL 2 DAY), 'Ședință foto de modă în aer liber.', 450.00, 1200.00, 'predata', DATE_SUB(NOW(), INTERVAL 1 DAY)
FROM `utilizatori` u WHERE u.email = 'ioana.marinescu@yahoo.com'
ON DUPLICATE KEY UPDATE `status` = 'predata';

-- Rezervare 3: Returnată parțial ('predata') pentru Radu Dumitrescu
INSERT INTO `rezervari` (`id`, `cod_rezervare`, `utilizator_id`, `data_ridicare`, `data_predare`, `observatii`, `total_chirie`, `total_garantie`, `status`, `creat_la`)
SELECT 103, 'RC-2026-103', u.id, DATE_SUB(CURDATE(), INTERVAL 3 DAY), CURDATE(), 'Comandă 3 microfoane Shure SM7B — returnat parțial 2 unități la ghișeu.', 210.00, 1500.00, 'predata', DATE_SUB(NOW(), INTERVAL 3 DAY)
FROM `utilizatori` u WHERE u.email = 'radu.dumitrescu@studio-video.ro'
ON DUPLICATE KEY UPDATE `status` = 'predata';

-- Rezervare 4: Întârziată ('predata', depășită) pentru Andrei Ionescu
INSERT INTO `rezervari` (`id`, `cod_rezervare`, `utilizator_id`, `data_ridicare`, `data_predare`, `observatii`, `total_chirie`, `total_garantie`, `taxa_intarziere`, `status`, `creat_la`)
SELECT 104, 'RC-2026-104', u.id, DATE_SUB(CURDATE(), INTERVAL 4 DAY), DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'Filmări prelungite nesemnalate. Termen returnare depășit cu 1 zi.', 380.00, 2800.00, 570.00, 'predata', DATE_SUB(NOW(), INTERVAL 4 DAY)
FROM `utilizatori` u WHERE u.email = 'client@studionord.ro'
ON DUPLICATE KEY UPDATE `status` = 'predata', `data_predare` = DATE_SUB(CURDATE(), INTERVAL 1 DAY);

-- 4. Articole asociate rezervărilor demo (RC-2026-101, RC-2026-102, RC-2026-103, RC-2026-104)
-- Pentru RC-2026-101: Sony FX3 Cinema Line (3 zile x 350 RON = 1050 RON, garanție 2500 RON)
INSERT INTO `articole_rezervare` (`rezervare_id`, `echipament_id`, `tip_tarif`, `cantitate`, `pret_unitar`, `garantie_unitara`)
SELECT 101, 1, '1_zi', 1, 1050.00, 2500.00
FROM DUAL
WHERE EXISTS (SELECT 1 FROM `rezervari` WHERE `id` = 101)
  AND NOT EXISTS (SELECT 1 FROM `articole_rezervare` WHERE `rezervare_id` = 101);

-- Pentru RC-2026-102: Sony FE 24-70mm f/2.8 GM II (3 zile x 150 RON = 450 RON, garanție 1200 RON)
INSERT INTO `articole_rezervare` (`rezervare_id`, `echipament_id`, `tip_tarif`, `cantitate`, `pret_unitar`, `garantie_unitara`)
SELECT 102, 3, '1_zi', 1, 450.00, 1200.00
FROM DUAL
WHERE EXISTS (SELECT 1 FROM `rezervari` WHERE `id` = 102)
  AND NOT EXISTS (SELECT 1 FROM `articole_rezervare` WHERE `rezervare_id` = 102);

-- Pentru RC-2026-103: 3x Shure SM7B Vocal Microphone (3 x 70 RON = 210 RON, garanție 3 x 500 RON = 1500 RON)
INSERT INTO `articole_rezervare` (`rezervare_id`, `echipament_id`, `tip_tarif`, `cantitate`, `pret_unitar`, `garantie_unitara`)
SELECT 103, 7, '1_zi', 3, 70.00, 500.00
FROM DUAL
WHERE EXISTS (SELECT 1 FROM `rezervari` WHERE `id` = 103)
  AND NOT EXISTS (SELECT 1 FROM `articole_rezervare` WHERE `rezervare_id` = 103);

-- Pentru RC-2026-104: Canon EOS R5 C Cinema (1 zi x 380 RON = 380 RON, garanție 2800 RON)
INSERT INTO `articole_rezervare` (`rezervare_id`, `echipament_id`, `tip_tarif`, `cantitate`, `pret_unitar`, `garantie_unitara`)
SELECT 104, 2, '1_zi', 1, 380.00, 2800.00
FROM DUAL
WHERE EXISTS (SELECT 1 FROM `rezervari` WHERE `id` = 104)
  AND NOT EXISTS (SELECT 1 FROM `articole_rezervare` WHERE `rezervare_id` = 104);

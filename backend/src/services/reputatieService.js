// backend/src/services/reputatieService.js
// Serviciu pentru calculul automat și manual al reputației clienților RentCam:
// 'nou' (Client nou), 'punctual' (Punctual), 'blacklist' (Blacklist).

const pool = require('../db');

/**
 * Clasifică reputația unui client pe baza flag-ului manual și a statisticilor din DB.
 * Un singur incident minor sau o singură anulare NU trimite clientul în blacklist.
 */
function clasificaReputatie({
  blacklisted = 0,
  motiv_blacklist = null,
  nr_returnate = 0,
  nr_anulate = 0,
  nr_daune = 0,
  nr_daune_majore = 0,
  nr_anulate_active = undefined,
  nr_daune_active = undefined,
  nr_daune_majore_active = undefined
}) {
  const esteBlacklistManual = Number(blacklisted) === 1;
  const nrRet = Number(nr_returnate || 0);
  const nrAnul = Number(nr_anulate || 0);
  const nrDaune = Number(nr_daune || 0);
  const nrDauneMajore = Number(nr_daune_majore || 0);

  // După o scoatere din Blacklist (blacklist_ridicat_la), doar incidentele noi declanșează auto-blacklist
  const nrAnulActive = Number(nr_anulate_active !== undefined ? nr_anulate_active : nrAnul);
  const nrDauneActive = Number(nr_daune_active !== undefined ? nr_daune_active : nrDaune);
  const nrDauneMajoreActive = Number(nr_daune_majore_active !== undefined ? nr_daune_majore_active : nrDauneMajore);

  const esteBlacklist =
    esteBlacklistManual ||
    nrDauneMajoreActive >= 1 ||
    nrDauneActive >= 2 ||
    nrAnulActive >= 3;

  let reputatie = 'nou';
  let motivFinal = motiv_blacklist ? String(motiv_blacklist).trim() : null;

  if (esteBlacklist) {
    reputatie = 'blacklist';
    if (!motivFinal) {
      if (nrDauneMajoreActive >= 1) {
        motivFinal = 'Blacklist automat: daună majoră înregistrată';
      } else if (nrDauneActive >= 2) {
        motivFinal = `Blacklist automat: ${nrDauneActive} echipamente avariate`;
      } else if (nrAnulActive >= 3) {
        motivFinal = `Blacklist automat: ${nrAnulActive} rezervări anulate`;
      } else {
        motivFinal = 'Blacklist manual aplicat de administrator';
      }
    }
  } else if (nrRet >= 1) {
    reputatie = 'punctual';
    motivFinal = null;
  } else {
    reputatie = 'nou';
    motivFinal = null;
  }

  return {
    reputatie,
    blacklisted: esteBlacklist ? 1 : 0,
    blacklisted_manual: esteBlacklistManual ? 1 : 0,
    motiv_blacklist: motivFinal,
    nr_returnate: nrRet,
    nr_anulate: nrAnul,
    nr_daune: nrDaune,
    nr_daune_majore: nrDauneMajore
  };
}

/**
 * Calculează reputația completă pentru un singur utilizator.
 */
async function calculeazaReputatieClient(utilizatorId, db = pool) {
  const [uRows] = await db.query(
    'SELECT id, blacklisted, motiv_blacklist, blacklist_ridicat_la FROM utilizatori WHERE id = ? LIMIT 1',
    [utilizatorId]
  );

  if (uRows.length === 0) {
    return clasificaReputatie({});
  }

  const u = uRows[0];
  const ridicatLa = u.blacklist_ridicat_la || null;

  const [[rezStats]] = await db.query(
    `SELECT
       COALESCE(SUM(CASE WHEN status = 'returnata' THEN 1 ELSE 0 END), 0) AS nr_returnate,
       COALESCE(SUM(CASE WHEN status = 'anulata' THEN 1 ELSE 0 END), 0) AS nr_anulate,
       COALESCE(SUM(CASE WHEN status = 'anulata' AND (? IS NULL OR creat_la > ?) THEN 1 ELSE 0 END), 0) AS nr_anulate_active
     FROM rezervari
     WHERE utilizator_id = ?`,
    [ridicatLa, ridicatLa, utilizatorId]
  );

  let nrDaune = 0;
  let nrDauneActive = 0;
  let nrDauneMajore = 0;
  let nrDauneMajoreActive = 0;
  try {
    const [[dauneStats]] = await db.query(
      `SELECT
         COUNT(*) AS nr_daune,
         COALESCE(SUM(CASE WHEN ? IS NULL OR rd.creat_la > ? THEN 1 ELSE 0 END), 0) AS nr_daune_active,
         COALESCE(SUM(
           CASE
             WHEN rd.tip_dauna LIKE '%Major%'
               OR rd.tip_dauna LIKE '%Total%'
               OR rd.tip_dauna LIKE '%Nereturnat%'
               OR rd.suma_retinuta >= 1000
             THEN 1 ELSE 0
           END
         ), 0) AS nr_daune_majore,
         COALESCE(SUM(
           CASE
             WHEN (? IS NULL OR rd.creat_la > ?)
               AND (
                 rd.tip_dauna LIKE '%Major%'
                 OR rd.tip_dauna LIKE '%Total%'
                 OR rd.tip_dauna LIKE '%Nereturnat%'
                 OR rd.suma_retinuta >= 1000
               )
             THEN 1 ELSE 0
           END
         ), 0) AS nr_daune_majore_active
       FROM rapoarte_dauna rd
       JOIN rezervari r ON rd.rezervare_id = r.id
       WHERE r.utilizator_id = ?`,
      [ridicatLa, ridicatLa, ridicatLa, ridicatLa, utilizatorId]
    );
    nrDaune = Number(dauneStats.nr_daune || 0);
    nrDauneActive = Number(dauneStats.nr_daune_active || 0);
    nrDauneMajore = Number(dauneStats.nr_daune_majore || 0);
    nrDauneMajoreActive = Number(dauneStats.nr_daune_majore_active || 0);
  } catch (err) {
    // Dacă tabela rapoarte_dauna nu există într-un mediu minimal, continuăm cu 0 daune
  }

  return clasificaReputatie({
    blacklisted: u.blacklisted,
    motiv_blacklist: u.motiv_blacklist,
    nr_returnate: rezStats.nr_returnate,
    nr_anulate: rezStats.nr_anulate,
    nr_daune: nrDaune,
    nr_daune_majore: nrDauneMajore,
    nr_anulate_active: rezStats.nr_anulate_active,
    nr_daune_active: nrDauneActive,
    nr_daune_majore_active: nrDauneMajoreActive
  });
}

/**
 * Calculează reputația în lot pentru o listă de ID-uri de utilizatori.
 */
async function obtineReputatiiPentruUtilizatori(utilizatorIds, db = pool) {
  const idsUnice = [...new Set((utilizatorIds || []).map(Number).filter((n) => !isNaN(n) && n > 0))];
  const rezultat = {};

  if (idsUnice.length === 0) {
    return rezultat;
  }

  const [uRows] = await db.query(
    'SELECT id, blacklisted, motiv_blacklist, blacklist_ridicat_la FROM utilizatori WHERE id IN (?)',
    [idsUnice]
  );

  const [rezRows] = await db.query(
    `SELECT
       r.utilizator_id,
       COALESCE(SUM(CASE WHEN r.status = 'returnata' THEN 1 ELSE 0 END), 0) AS nr_returnate,
       COALESCE(SUM(CASE WHEN r.status = 'anulata' THEN 1 ELSE 0 END), 0) AS nr_anulate,
       COALESCE(SUM(
         CASE
           WHEN r.status = 'anulata'
             AND (u.blacklist_ridicat_la IS NULL OR r.creat_la > u.blacklist_ridicat_la)
           THEN 1 ELSE 0
         END
       ), 0) AS nr_anulate_active
     FROM rezervari r
     JOIN utilizatori u ON r.utilizator_id = u.id
     WHERE r.utilizator_id IN (?)
     GROUP BY r.utilizator_id`,
    [idsUnice]
  );

  const mapRez = {};
  for (const row of rezRows) {
    mapRez[row.utilizator_id] = row;
  }

  const mapDaune = {};
  try {
    const [dauneRows] = await db.query(
      `SELECT
         r.utilizator_id,
         COUNT(*) AS nr_daune,
         COALESCE(SUM(
           CASE
             WHEN u.blacklist_ridicat_la IS NULL OR rd.creat_la > u.blacklist_ridicat_la
             THEN 1 ELSE 0
           END
         ), 0) AS nr_daune_active,
         COALESCE(SUM(
           CASE
             WHEN rd.tip_dauna LIKE '%Major%'
               OR rd.tip_dauna LIKE '%Total%'
               OR rd.tip_dauna LIKE '%Nereturnat%'
               OR rd.suma_retinuta >= 1000
             THEN 1 ELSE 0
           END
         ), 0) AS nr_daune_majore,
         COALESCE(SUM(
           CASE
             WHEN (u.blacklist_ridicat_la IS NULL OR rd.creat_la > u.blacklist_ridicat_la)
               AND (
                 rd.tip_dauna LIKE '%Major%'
                 OR rd.tip_dauna LIKE '%Total%'
                 OR rd.tip_dauna LIKE '%Nereturnat%'
                 OR rd.suma_retinuta >= 1000
               )
             THEN 1 ELSE 0
           END
         ), 0) AS nr_daune_majore_active
       FROM rapoarte_dauna rd
       JOIN rezervari r ON rd.rezervare_id = r.id
       JOIN utilizatori u ON r.utilizator_id = u.id
       WHERE r.utilizator_id IN (?)
       GROUP BY r.utilizator_id`,
      [idsUnice]
    );
    for (const row of dauneRows) {
      mapDaune[row.utilizator_id] = row;
    }
  } catch (err) {
    // Ignoră dacă tabela rapoarte_dauna nu există
  }

  for (const u of uRows) {
    const rStat = mapRez[u.id] || {};
    const dStat = mapDaune[u.id] || {};
    rezultat[u.id] = clasificaReputatie({
      blacklisted: u.blacklisted,
      motiv_blacklist: u.motiv_blacklist,
      nr_returnate: rStat.nr_returnate || 0,
      nr_anulate: rStat.nr_anulate || 0,
      nr_daune: dStat.nr_daune || 0,
      nr_daune_majore: dStat.nr_daune_majore || 0,
      nr_anulate_active: rStat.nr_anulate_active || 0,
      nr_daune_active: dStat.nr_daune_active || 0,
      nr_daune_majore_active: dStat.nr_daune_majore_active || 0
    });
  }

  return rezultat;
}

module.exports = {
  clasificaReputatie,
  calculeazaReputatieClient,
  obtineReputatiiPentruUtilizatori
};

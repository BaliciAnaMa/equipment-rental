// backend/src/services/lateFeeJob.js
// Job automat programat pentru detectarea rezervărilor depășite și calculul taxelor de întârziere
// Rulare automată la fiecare 15 minute și declanșare manuală la cerere (demo).

const pool = require('../db');
const { calculeazaTaxaIntarziere, ronToBani, baniToRon } = require('./pricingEngine');
const { notificaIntarziere } = require('./emailService');

let intervalJob = null;

/**
 * Rulează verificarea pentru toate rezervările aflate în derulare ('predata')
 * a căror dată de predare a expirat raportat la data și ora curentă.
 */
async function verificaIntarzieri() {
  console.log('[LateFeeJob] Verificare programată întârzieri în derulare...');
  try {
    const dataCurentaStr = new Date().toISOString().slice(0, 10);

    // Căutăm rezervările active ('predata') a căror dată de predare < data curentă
    // sau cele din tabela unități fizice care sunt încă active
    const [rezervariIntarziate] = await pool.query(`
      SELECT r.*, 
             u.id AS client_id, u.nume_complet AS client_nume, u.email AS client_email, u.telefon AS client_telefon
      FROM rezervari r
      JOIN utilizatori u ON r.utilizator_id = u.id
      WHERE r.status = 'predata' AND r.data_predare < ?
    `, [dataCurentaStr]);

    const rezultateProcesate = [];

    for (const rez of rezervariIntarziate) {
      const dataPredare = new Date(rez.data_predare);
      const dataAcum = new Date();
      dataPredare.setHours(18, 0, 0, 0); // Termen standard 18:00 în ziua de predare

      const diferentaMs = dataAcum.getTime() - dataPredare.getTime();
      if (diferentaMs <= 0) continue;

      const totalOre = Math.floor(diferentaMs / (1000 * 60 * 60));
      const zileIntarziere = Math.floor(totalOre / 24);
      const oreIntarziere = totalOre % 24;

      // Calcul taxă de întârziere strict în bani întregi (fără aritmetică pe float)
      const totalChirieBani = ronToBani(rez.total_chirie);
      const tarifZiBani = totalChirieBani > 0 ? Math.round(totalChirieBani / 3) : 15000;
      const calcul = calculeazaTaxaIntarziere({
        pret1ZiRon: baniToRon(tarifZiBani),
        garantieRon: rez.total_garantie,
        oreIntarziere,
        zileIntarziere
      });

      // Actualizăm sau notăm taxa în rezervare dacă există coloana `taxa_intarziere`
      try {
        await pool.query(
          'UPDATE rezervari SET taxa_intarziere = ? WHERE id = ?',
          [calcul.taxaRon, rez.id]
        );
      } catch (colErr) {
        // Dacă coloana nu există încă, o ignorăm silențios
      }

      // Trimitem e-mail și notificare clientului
      await notificaIntarziere({
        client: {
          id: rez.client_id,
          nume_complet: rez.client_nume,
          email: rez.client_email
        },
        rezervare: rez,
        calculIntarziere: calcul
      });

      rezultateProcesate.push({
        rezervareId: rez.id,
        codRezervare: rez.cod_rezervare,
        client: rez.client_nume,
        email: rez.client_email,
        dataPredare: rez.data_predare,
        oreIntarziere: totalOre,
        taxaCalculata: calcul.taxaRon,
        estePlafonat: calcul.estePlafonat
      });
    }

    console.log(`[LateFeeJob] Verificare încheiată. ${rezultateProcesate.length} rezervări depășite identificate.`);
    return {
      rulareLa: new Date().toISOString(),
      numarIntarzieri: rezultateProcesate.length,
      rezervari: rezultateProcesate
    };
  } catch (err) {
    console.error('[LateFeeJob] Eroare la verificarea întârzierilor:', err.message);
    throw err;
  }
}

/**
 * Pornește jobul periodic (la fiecare 15 minute)
 */
function pornesteLateFeeJob(intervalMinute = 15) {
  if (intervalJob) {
    clearInterval(intervalJob);
  }
  const ms = intervalMinute * 60 * 1000;
  console.log(`[LateFeeJob] Serviciu programat inițializat (interval: ${intervalMinute} minute).`);
  // Rulare inițială la pornire
  setTimeout(() => {
    verificaIntarzieri().catch(() => {});
  }, 10000);

  intervalJob = setInterval(() => {
    verificaIntarzieri().catch(() => {});
  }, ms);
}

function opresteLateFeeJob() {
  if (intervalJob) {
    clearInterval(intervalJob);
    intervalJob = null;
  }
}

module.exports = {
  verificaIntarzieri,
  pornesteLateFeeJob,
  opresteLateFeeJob
};

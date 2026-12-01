// backend/src/services/pricingEngine.js
// Motor de calcul tarifar optimizat și calcule monetare în întregi (bani: 1 RON = 100 bani)
// Elimină erorile de virgulă mobilă (floating-point).

/**
 * Convertește o valoare din RON (număr sau string decimal, ex: 150.50) în întreg bani (integer, ex: 15050).
 */
function ronToBani(ron) {
  if (ron === null || ron === undefined || isNaN(Number(ron))) {
    return 0;
  }
  // Folosim rotunjire la cel mai apropiat întreg pentru a evita micro-erori IEEE 754 (ex: 150.50 * 100 = 15050.000000000002)
  return Math.round(Number(ron) * 100);
}

/**
 * Convertește o valoare din bani (întreg) în RON cu 2 zecimale (string sau număr cu toFixed(2)).
 */
function baniToRon(bani) {
  const sumaBani = Math.round(Number(bani) || 0);
  return (sumaBani / 100).toFixed(2);
}

/**
 * Calculează numărul de zile calendaristice între două date (inclusiv sau exclusiv pe 24h).
 * Dacă data_ridicare = data_predare, considerăm minim 1 zi de închiriere.
 */
function calculeazaZile(dataStart, dataEnd) {
  const d1 = new Date(dataStart);
  const d2 = new Date(dataEnd);
  d1.setHours(0, 0, 0, 0);
  d2.setHours(0, 0, 0, 0);

  const diffMs = d2.getTime() - d1.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays <= 0 ? 1 : diffDays);
}

/**
 * Verifică dacă un interval (start -> end) este strict un interval de weekend eligibil
 * pentru tariful promoțional de weekend (ex. Vineri după-masă până Luni dimineață: 3 zile calendaristice).
 * Start vineri (ziua 5) și end duminică (0) sau luni (1).
 */
function esteWeekendEligibil(dataStart, dataEnd) {
  const d1 = new Date(dataStart);
  const d2 = new Date(dataEnd);
  const ziStart = d1.getDay(); // 0 = duminica, 5 = vineri, 6 = sambata
  const ziEnd = d2.getDay();
  const zile = calculeazaZile(dataStart, dataEnd);

  // Vineri -> Luni (3 zile) sau Vineri -> Duminica (2 zile) sau Sambata -> Luni (2 zile)
  if (zile <= 3 && (ziStart === 5 || ziStart === 6) && (ziEnd === 0 || ziEnd === 1 || ziEnd === 6)) {
    return true;
  }
  return false;
}

/**
 * Calculează cel mai bun/optim preț (minim) pentru închirierea unui echipament
 * pe o durată specificată în zile (sau interval start/end).
 *
 * Ratele echipamentului (pot fi furnizate în RON sau în bani):
 * - pret_1_zi (sau pret1ZiBani)
 * - pret_weekend (sau pretWeekendBani)
 * - pret_7_zile (sau pret7ZileBani)
 *
 * Algoritmul compară combinațiile posibile:
 *  1. Zile individuale simple: `zile * pret_1_zi`
 *  2. Pachet weekend dacă e cazul (pentru weekenduri calendaristice)
 *  3. Săptămâni + rest zile: `floor(zile / 7) * pret_7_zile + (zile % 7) * pret_1_zi`
 *  4. Săptămâni + weekend + rest zile (dacă include un weekend)
 *  5. Plafonare la următoarea săptămână întreagă: `ceil(zile / 7) * pret_7_zile` (ex. 9 zile vs 2 săptămâni)
 *
 * Returnează:
 * {
 *   zile: number,
 *   pretOptimBani: number,
 *   pretOptimRon: string,
 *   economieBani: number,
 *   economieRon: string,
 *   combinatie: string,
 *   detaliiOptiuni: array
 * }
 */
function calculeazaPretOptim(optiuni) {
  const {
    dataStart,
    dataEnd,
    zileSpecificate,
    pret_1_zi,
    pret_weekend,
    pret_7_zile,
    includeWeekend = false
  } = optiuni;

  const zile = zileSpecificate !== undefined
    ? Number(zileSpecificate)
    : calculeazaZile(dataStart, dataEnd);

  const p1Bani = ronToBani(pret_1_zi);
  // Dacă pret_weekend nu e configurat, default este 1.5x pret_1_zi
  const pwBani = pret_weekend ? ronToBani(pret_weekend) : Math.round(p1Bani * 1.5);
  // Dacă pret_7_zile nu e configurat, default este 4x pret_1_zi
  const p7Bani = pret_7_zile ? ronToBani(pret_7_zile) : p1Bani * 4;

  const optiuniCalcul = [];

  // Varianta 1: Doar zile individuale
  const costZileIndiv = zile * p1Bani;
  optiuniCalcul.push({
    nume: `${zile} zile individuale`,
    bani: costZileIndiv,
    descriere: `${zile} × ${baniToRon(p1Bani)} RON`
  });

  // Varianta 2: Dacă perioada este weekend eligibil (1-3 zile acoperind vineri-duminică/luni)
  const isWeekend = includeWeekend || (dataStart && dataEnd && esteWeekendEligibil(dataStart, dataEnd));
  if (isWeekend && zile <= 3) {
    optiuniCalcul.push({
      nume: 'Pachet Weekend Promoțional',
      bani: pwBani,
      descriere: `Tarif fix weekend: ${baniToRon(pwBani)} RON`
    });
  }

  // Varianta 3: Săptămâni întregi + rest zile individuale
  if (zile >= 7) {
    const saptamani = Math.floor(zile / 7);
    const restZile = zile % 7;
    const costSaptamaniPlusZile = (saptamani * p7Bani) + (restZile * p1Bani);
    optiuniCalcul.push({
      nume: `${saptamani} săptămână(i) + ${restZile} zile`,
      bani: costSaptamaniPlusZile,
      descriere: `${saptamani} × ${baniToRon(p7Bani)} + ${restZile} × ${baniToRon(p1Bani)} RON`
    });

    // Varianta 3b: Săptămâni + pachet weekend (dacă restul de zile acoperă un weekend, ex: 2-3 zile de weekend)
    if (restZile >= 2) {
      const restDupaWeekend = Math.max(0, restZile - (restZile === 3 ? 3 : 2));
      const costSaptPlusWk = (saptamani * p7Bani) + pwBani + (restDupaWeekend * p1Bani);
      optiuniCalcul.push({
        nume: `${saptamani} săptămână(i) + 1 weekend + ${restDupaWeekend} zile`,
        bani: costSaptPlusWk,
        descriere: `${saptamani} × ${baniToRon(p7Bani)} + ${baniToRon(pwBani)} + ${restDupaWeekend} × ${baniToRon(p1Bani)} RON`
      });
    }

    // Varianta 4: Plafonare la următoarea săptămână completă
    // (Exemplu: 9 zile sau 12 zile ar putea fi mai ieftine luate direct ca 2 săptămâni dacă 2 * p7 < 1 * p7 + 2 * p1)
    const urmatoareaSaptamana = Math.ceil(zile / 7);
    const costPlafonatSaptamani = urmatoareaSaptamana * p7Bani;
    optiuniCalcul.push({
      nume: `${urmatoareaSaptamana} săptămâni (plafonat)`,
      bani: costPlafonatSaptamani,
      descriere: `${urmatoareaSaptamana} × ${baniToRon(p7Bani)} RON (plafon de volum)`
    });
  } else if (zile >= 4) {
    // Dacă zile < 7 dar >= 4, verificăm dacă o săptămână întreagă (4x tariful zilnic) e mai ieftină decât zilele individuale!
    // De ex: la 5 zile individuale = 5 * p1; o săptămână întreagă = 4 * p1 -> clientul plătește doar tariful de săptămână!
    optiuniCalcul.push({
      nume: '1 săptămână (plafonat)',
      bani: p7Bani,
      descriere: `Plafon săptămânal promoțional: ${baniToRon(p7Bani)} RON`
    });
  }

  // Găsim opțiunea cu costul minim (prețul optim)
  optiuniCalcul.sort((a, b) => a.bani - b.bani);
  const ceaMaiBuna = optiuniCalcul[0];

  const economieBani = Math.max(0, costZileIndiv - ceaMaiBuna.bani);

  return {
    zile,
    pretOptimBani: ceaMaiBuna.bani,
    pretOptimRon: baniToRon(ceaMaiBuna.bani),
    economieBani,
    economieRon: baniToRon(economieBani),
    combinatie: ceaMaiBuna.nume,
    costZileIndivBani: costZileIndiv,
    costZileIndivRon: baniToRon(costZileIndiv),
    detaliiOptiuni: optiuniCalcul
  };
}

/**
 * Calculează taxa de întârziere (Late Fee) în bani întregi:
 * - Tarif per oră de întârziere: ex. 10% din tariful de o zi per oră
 * - Tarif per zi de întârziere: tariful zilnic + 50% penalitate de depășire neautorizată (1.5x)
 * - Plafon maxim de penalizare: valoarea integrală a garanției echipamentului sau 3x tariful săptămânal.
 */
function calculeazaTaxaIntarziere({
  pret1ZiRon,
  garantieRon,
  oreIntarziere,
  zileIntarziere
}) {
  const p1Bani = ronToBani(pret1ZiRon);
  const garantieBani = ronToBani(garantieRon);

  let ore = Math.max(0, Number(oreIntarziere) || 0);
  let zile = Math.max(0, Number(zileIntarziere) || 0);

  if (zile === 0 && ore > 0) {
    zile = Math.floor(ore / 24);
    ore = ore % 24;
  }

  // 10% din chiria pe o zi per oră de întârziere
  const taxaOreBani = ore * Math.round(p1Bani * 0.10);
  // 1.5x chiria pe zi pentru fiecare zi de întârziere
  const taxaZileBani = zile * Math.round(p1Bani * 1.50);

  let totalTaxaBani = taxaOreBani + taxaZileBani;

  // Plafon maxim: nu poate depăși garanția totală a echipamentului
  let estePlafonat = false;
  if (garantieBani > 0 && totalTaxaBani > garantieBani) {
    totalTaxaBani = garantieBani;
    estePlafonat = true;
  }

  return {
    oreIntarziere: ore,
    zileIntarziere: zile,
    taxaBani: totalTaxaBani,
    taxaRon: baniToRon(totalTaxaBani),
    estePlafonat,
    plafonMaximBani: garantieBani,
    plafonMaximRon: baniToRon(garantieBani)
  };
}

/**
 * Calculează reținerile din garanție și returnarea parțială în bani întregi.
 */
function calculeazaRetinereGarantie(totalGarantieRon, procentSauSumaRetinuta, esteProcent = true) {
  const garantieBani = ronToBani(totalGarantieRon);
  let retinereBani = 0;

  if (esteProcent) {
    const procent = Math.min(100, Math.max(0, Number(procentSauSumaRetinuta) || 0));
    retinereBani = Math.round((garantieBani * procent) / 100);
  } else {
    retinereBani = Math.min(garantieBani, Math.max(0, ronToBani(procentSauSumaRetinuta)));
  }

  const rambursatBani = garantieBani - retinereBani;

  return {
    garantieInitialaBani: garantieBani,
    garantieInitialaRon: baniToRon(garantieBani),
    retinereBani,
    retinereRon: baniToRon(retinereBani),
    rambursatBani,
    rambursatRon: baniToRon(rambursatBani)
  };
}

module.exports = {
  ronToBani,
  baniToRon,
  calculeazaZile,
  esteWeekendEligibil,
  calculeazaPretOptim,
  calculeazaTaxaIntarziere,
  calculeazaRetinereGarantie
};

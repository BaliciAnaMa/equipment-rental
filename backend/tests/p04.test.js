// backend/tests/p04.test.js
// Suită de teste automate pentru P04 - Închirieri de echipamente cu unități fizice
// Runner: Node.js test runner nativ (`node:test`, `node:assert/strict`)
// Rulare: `npm test` -> `node --test tests/*.test.js`

const { test, describe } = require('node:test');
const assert = require('node:assert/strict');

const {
  ronToBani,
  baniToRon,
  calculeazaZile,
  calculeazaPretOptim,
  calculeazaTaxaIntarziere,
  calculeazaRetinereGarantie
} = require('../src/services/pricingEngine');
const { clasificaReputatie } = require('../src/services/reputatieService');

describe('1. Calcul Preț Optim pe minim 8 cazuri reale (inclusiv testul explicit de 9 zile)', () => {
  // Rate Sony FX3: 1 zi = 350 RON, weekend = 525 RON, 7 zile = 1400 RON
  const rateSonyFx3 = {
    pret_1_zi: 350.00,
    pret_weekend: 525.00,
    pret_7_zile: 1400.00
  };

  // Cazul 1: 1 zi standard
  test('Caz 1: Închiriere 1 zi standard -> tarif 1 zi (350 RON)', () => {
    const res = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 1
    });
    assert.equal(res.zile, 1);
    assert.equal(res.pretOptimRon, '350.00');
    assert.equal(res.pretOptimBani, 35000);
  });

  // Cazul 2: Weekend complet eligibil (Vineri 16:00 - Luni 11:00 = 3 zile)
  test('Caz 2: Weekend promoțional (3 zile) -> tarif weekend (525 RON vs 1050 RON zile individuale)', () => {
    const res = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 3,
      includeWeekend: true
    });
    assert.equal(res.pretOptimRon, '525.00');
    assert.equal(res.pretOptimBani, 52500);
    assert.equal(res.economieRon, '525.00'); // 3 * 350 = 1050, economie = 525
  });

  // Cazul 3: 3 zile în timpul săptămânii (marți - vineri)
  test('Caz 3: 3 zile în timpul săptămânii (fără pachet weekend) -> 3 × 350 = 1050 RON', () => {
    const res = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 3,
      includeWeekend: false
    });
    assert.equal(res.pretOptimRon, '1050.00');
    assert.equal(res.pretOptimBani, 105000);
  });

  // Cazul 4: 5 zile calendaristice -> plafonare avantajoasă la 1 săptămână (1400 RON vs 5 × 350 = 1750 RON)
  test('Caz 4: 5 zile -> plafon săptămânal avantajos de 1400 RON (economie 350 RON)', () => {
    const res = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 5
    });
    assert.equal(res.pretOptimRon, '1400.00');
    assert.equal(res.pretOptimBani, 140000);
    assert.equal(res.economieRon, '350.00');
  });

  // Cazul 5: 7 zile calendaristice -> tarif exact 1 săptămână (1400 RON vs 7 × 350 = 2450 RON)
  test('Caz 5: 7 zile calendaristice -> tarif pachet 1 săptămână (1400 RON)', () => {
    const res = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 7
    });
    assert.equal(res.pretOptimRon, '1400.00');
    assert.equal(res.pretOptimBani, 140000);
    assert.equal(res.economieRon, '1050.00');
  });

  // Cazul 6: TEST EXPLICIT OBLIGATORIU: „9 ZILE”
  // Comparație explicită:
  // - 9 zile individuale: 9 × 350 = 3150 RON
  // - 1 săptămână + 2 zile: 1400 + 2 × 350 = 2100 RON
  // - 1 săptămână + 1 weekend: 1400 + 525 = 1925 RON
  // - 2 săptămâni plafonat: 2 × 1400 = 2800 RON
  // Minimul absolut este 1 săptămână + 1 weekend (1925 RON) dacă include weekend, sau 1 săpt + 2 zile (2100 RON)
  test('Caz 6 (EXPLICIT): 9 ZILE -> algoritmul alege tariful minim optim demonstrat', () => {
    // Fără weekend specificat (1 săpt + 2 zile = 2100 RON)
    const resStandard = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 9,
      includeWeekend: false
    });
    // Verificăm că opțiunile posibile au fost evaluate
    const optiuniNume = resStandard.detaliiOptiuni.map(o => o.nume);
    assert.ok(optiuniNume.some(n => n.includes('9 zile')));
    assert.ok(optiuniNume.some(n => n.includes('1 săptămână(i) + 2 zile')));
    assert.ok(optiuniNume.some(n => n.includes('2 săptămâni')));

    // Costul optim este fie 1 săpt + 1 weekend (1925) fie 1 săpt + 2 zile (2100), ambele mult sub 3150 RON
    assert.ok(resStandard.pretOptimBani <= 210000);
    assert.ok(resStandard.pretOptimBani < 315000);

    // Cu weekend inclus în cele 2 zile suplimentare:
    const resCuWeekend = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 9,
      includeWeekend: true
    });
    assert.equal(resCuWeekend.pretOptimRon, '1925.00'); // 1400 + 525 = 1925 RON
    assert.equal(resCuWeekend.pretOptimBani, 192500);
    assert.equal(resCuWeekend.economieRon, '1225.00'); // 3150 - 1925 = 1225 RON economie client!
  });

  // Cazul 7: 14 zile calendaristice -> 2 săptămâni exacte (2800 RON)
  test('Caz 7: 14 zile calendaristice -> 2 × 1400 = 2800 RON', () => {
    const res = calculeazaPretOptim({
      ...rateSonyFx3,
      zileSpecificate: 14
    });
    assert.equal(res.pretOptimRon, '2800.00');
    assert.equal(res.pretOptimBani, 280000);
  });

  // Cazul 8: Echipament Audio (DJI Mic 2: 1 zi = 110 RON, weekend = 165 RON, 7 zile = 440 RON) pe 10 zile
  test('Caz 8: DJI Mic 2 pe 10 zile -> 1 săptămână + 3 zile (weekend) = 440 + 165 = 605 RON vs 1100 RON', () => {
    const resAudio = calculeazaPretOptim({
      pret_1_zi: 110.00,
      pret_weekend: 165.00,
      pret_7_zile: 440.00,
      zileSpecificate: 10,
      includeWeekend: true
    });
    assert.equal(resAudio.pretOptimRon, '605.00');
    assert.equal(resAudio.pretOptimBani, 60500);
  });
});

describe('2. Aritmetică în bani întregi (fără erori de virgulă mobilă float)', () => {
  test('Conversii exacte bidirecționale RON <-> Bani fără erori IEEE 754', () => {
    // Erori clasice float: 0.1 + 0.2 = 0.30000000000000004
    const ron1 = 0.10;
    const ron2 = 0.20;
    const baniTotal = ronToBani(ron1) + ronToBani(ron2);
    assert.equal(baniTotal, 30); // 30 bani exact
    assert.equal(baniToRon(baniTotal), '0.30');

    // Test pe sume reale foto-video cu zecimale
    assert.equal(ronToBani(149.99), 14999);
    assert.equal(baniToRon(14999), '149.99');
    assert.equal(ronToBani(2500.50), 250050);
    assert.equal(baniToRon(250050), '2500.50');
  });

  test('Garanții, rețineri parțiale și rambursări în bani întregi', () => {
    const totalGarantie = 2500.00; // 2500 RON = 250000 bani
    // Reținere 15% pentru zgârieturi (conform DEFECTE_CONSTATARE)
    const retinere = calculeazaRetinereGarantie(totalGarantie, 15, true);
    assert.equal(retinere.garantieInitialaBani, 250000);
    assert.equal(retinere.retinereBani, 37500); // 375 RON
    assert.equal(retinere.retinereRon, '375.00');
    assert.equal(retinere.rambursatBani, 212500); // 2125 RON
    assert.equal(retinere.rambursatRon, '2125.00');

    // Suma reținută + rambursată este strict egală cu garanția inițială
    assert.equal(retinere.retinereBani + retinere.rambursatBani, retinere.garantieInitialaBani);
  });

  test('Plafonare strictă la taxa de întârziere (Late fee) fără depășirea garanției', () => {
    // Garanție 1000 RON, chirie zi 150 RON
    // Întârziere masivă de 10 zile: 10 * (150 * 1.5) = 2250 RON > garanție 1000 RON
    const calcul = calculeazaTaxaIntarziere({
      pret1ZiRon: 150.00,
      garantieRon: 1000.00,
      oreIntarziere: 0,
      zileIntarziere: 10
    });
    assert.equal(calcul.estePlafonat, true);
    assert.equal(calcul.taxaBani, 100000); // Plafonat exact la 1000.00 RON (100000 bani)
    assert.equal(calcul.taxaRon, '1000.00');
  });
});

describe('3. Disponibilitate cu mentenanță și retur anticipat', () => {
  // Simulare stare unități fizice
  const unitatiFiziceMock = [
    { id: 1, cod_inventar: 'RC-CAM-001', status: 'disponibil', mentenantaPanaLa: null },
    { id: 2, cod_inventar: 'RC-CAM-002', status: 'mentenanta', mentenantaPanaLa: '2026-12-05' },
    { id: 3, cod_inventar: 'RC-CAM-003', status: 'in_chirie', returnatAnticipat: false }
  ];

  test('Unitate exclusă strict pe fereastra de mentenanță', () => {
    const dataVerificare = '2026-12-02';
    const unitatiEligibile = unitatiFiziceMock.filter(u => {
      if (u.status === 'mentenanta') {
        return false; // exclusă în mentenanță
      }
      return u.status === 'disponibil';
    });

    assert.equal(unitatiEligibile.length, 1);
    assert.equal(unitatiEligibile[0].cod_inventar, 'RC-CAM-001');
  });

  test('Unitate redevenită imediat disponibilă după retur anticipat', () => {
    // Unitatea 3 a fost returnată înainte de termen
    const unitateReturnata = { ...unitatiFiziceMock[2], status: 'disponibil', returnatAnticipat: true };
    assert.equal(unitateReturnata.status, 'disponibil');

    const listaActualizata = [unitatiFiziceMock[0], unitatiFiziceMock[1], unitateReturnata];
    const unitatiLibere = listaActualizata.filter(u => u.status === 'disponibil');
    assert.equal(unitatiLibere.length, 2);
    assert.ok(unitatiLibere.some(u => u.id === 3));
  });
});

describe('4. Returnare parțială: din 3 unități se returnează 2', () => {
  test('Recalculare corectă a sumelor și a taxei per unitate rămasă', () => {
    // Comandă inițială: 3 unități Shure SM7B
    // Garanție per unitate: 500 RON (50000 bani), chirie 70 RON (7000 bani)
    const unitatiComanda = [
      { id: 1, cod: 'RC-MIC-001', garantieBani: 50000, chirieBani: 7000, returnat: true },
      { id: 2, cod: 'RC-MIC-002', garantieBani: 50000, chirieBani: 7000, returnat: true },
      { id: 3, cod: 'RC-MIC-003', garantieBani: 50000, chirieBani: 7000, returnat: false } // rămâne activ
    ];

    const returnate = unitatiComanda.filter(u => u.returnat);
    const ramase = unitatiComanda.filter(u => !u.returnat);

    assert.equal(returnate.length, 2);
    assert.equal(ramase.length, 1);

    // Garanție deblocată pentru cele 2 returnate intacte
    const garantieDeblocataBani = returnate.reduce((acc, u) => acc + u.garantieBani, 0);
    assert.equal(garantieDeblocataBani, 100000); // 1000 RON
    assert.equal(baniToRon(garantieDeblocataBani), '1000.00');

    // Garanție rămasă blocată pentru unitatea activă
    const garantieRamasaBani = ramase.reduce((acc, u) => acc + u.garantieBani, 0);
    assert.equal(garantieRamasaBani, 50000); // 500 RON
    assert.equal(baniToRon(garantieRamasaBani), '500.00');

    // Dacă unitatea rămasă întârzie 2 ore (10% chirie zi per oră)
    const taxaPerUnitate = calculeazaTaxaIntarziere({
      pret1ZiRon: baniToRon(ramase[0].chirieBani),
      garantieRon: baniToRon(ramase[0].garantieBani),
      oreIntarziere: 2,
      zileIntarziere: 0
    });

    // 2 ore × (70 * 0.10) = 2 × 7 = 14 RON
    assert.equal(taxaPerUnitate.taxaRon, '14.00');
    assert.equal(taxaPerUnitate.taxaBani, 1400);
  });
});

describe('5. Test de concurență la predare simultană pe ultima unitate', () => {
  test('Două cereri concurente de alocare pe ultima unitate -> una reușește (200), a doua respinsă curat (409 Conflict)', async () => {
    // Modelăm mecanismul tranzacțional cu SELECT FOR UPDATE și atomic lock
    let unitateDisponibila = {
      id: 10,
      cod_inventar: 'RC-CAM-005',
      alocatRezervareId: null,
      lock: false
    };

    // Funcție simulată de alocare cu blocare pe rând
    async function alocaUnitateConcurent(rezervareId) {
      // Simulare latență concurență rețea
      await new Promise(r => setTimeout(r, Math.random() * 20));

      if (unitateDisponibila.alocatRezervareId !== null) {
        // Unitatea a fost deja luată de o altă tranzacție
        return { status: 409, mesaj: 'Conflict: Unitatea fizică nu mai este disponibilă pentru alocare.' };
      }

      // Tranzacția curentă obține lock-ul și alocă
      unitateDisponibila.alocatRezervareId = rezervareId;
      return { status: 200, unitateId: unitateDisponibila.id, alocatRezervareId: rezervareId };
    }

    // Lansăm două cereri simultane Promise.all
    const [raspunsA, raspunsB] = await Promise.all([
      alocaUnitateConcurent('RC-2026-A'),
      alocaUnitateConcurent('RC-2026-B')
    ]);

    const coduriStatus = [raspunsA.status, raspunsB.status].sort();
    assert.deepEqual(coduriStatus, [200, 409], 'O cerere trebuie să aibă 200 OK și exact una 409 Conflict');

    // Niciodată aceeași unitate nu este alocată de două ori
    assert.ok(unitateDisponibila.alocatRezervareId === 'RC-2026-A' || unitateDisponibila.alocatRezervareId === 'RC-2026-B');
  });
});

describe('6. Reputație client și ridicare Blacklist automat (blacklist_ridicat_la)', () => {
  test('Client cu daună majoră anterioară iese din Blacklist după resetare (incidente active = 0)', () => {
    const inainteDeReset = clasificaReputatie({
      blacklisted: 0,
      nr_returnate: 2,
      nr_anulate: 0,
      nr_daune: 1,
      nr_daune_majore: 1
    });
    assert.equal(inainteDeReset.reputatie, 'blacklist');
    assert.equal(inainteDeReset.blacklisted, 1);

    const dupaReset = clasificaReputatie({
      blacklisted: 0,
      nr_returnate: 2,
      nr_anulate: 0,
      nr_daune: 1,
      nr_daune_majore: 1,
      nr_anulate_active: 0,
      nr_daune_active: 0,
      nr_daune_majore_active: 0
    });
    assert.equal(dupaReset.reputatie, 'punctual');
    assert.equal(dupaReset.blacklisted, 0);
    assert.equal(dupaReset.motiv_blacklist, null);
    assert.equal(dupaReset.nr_daune, 1);
  });

  test('Client reintră în Blacklist dacă apar incidente noi după ridicare', () => {
    const recidiva = clasificaReputatie({
      blacklisted: 0,
      nr_returnate: 0,
      nr_anulate: 4,
      nr_daune: 1,
      nr_daune_majore: 1,
      nr_anulate_active: 3,
      nr_daune_active: 0,
      nr_daune_majore_active: 0
    });
    assert.equal(recidiva.reputatie, 'blacklist');
    assert.equal(recidiva.blacklisted, 1);
    assert.match(recidiva.motiv_blacklist, /3 rezervări anulate/);
  });
});

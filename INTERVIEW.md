# INTERVIEW — Interviu Operațional la Ghișeu (RentCam Studio SRL)

<!-- RentCam Studio SRL: P04 - Închirieri de echipamente cu unități fizice -->
> **Persoană intervievată:** Andrei Popescu — Șef Operațiuni Ghișeu Predare/Primire, RentCam Studio  
> **Intervievator:** Echipa de Dezvoltare Software RentCam  
> **Locație & Data:** Ghișeul Central RentCam (Str. Calea Dumbrăvii nr. 34, 550378 Sibiu), 30 Noiembrie 2026  
> **Obiectiv:** Clarificarea procedurilor concrete de lucru la tejghea, a scenariilor de excepție (daune, retururi fracționate, întârzieri) și a cerințelor de trasabilitate tehnică.

---

### Întrebarea 1: Care este fluxul exact când un client vine la tejghea să ridice echipamentele rezervate online?

**Andrei Popescu (Operator Ghișeu):**  
„Primul lucru pe care îl fac este să cer un act de identitate (carte de identitate sau pașaport) și să verific dacă persoana care se prezintă este titularul comenzii sau un delegat autorizat al companiei de producție. În sistem bifez imediat `Act Identitate Verificat`.

Apoi deschid cutia sau geanta fiecărui echipament și verific **Checklist-ul de Accesorii**: acumulatori originali încărcați, încărcător dublu, cabluri specifice (XLR sau USB-C), capacele de montură și cardurile de memorie. Dacă totul este complet, bifez `Checklist Accesorii Inspectat`.

În final, verific garanția — dacă a fost preautorizată online pe card sau încasată la POS-ul de la ghișeu. Sistemul RentCam nu ne lasă să apăsăm pe `Confirmă Predarea` decât dacă toate aceste trei căsuțe sunt bifate cu verde. La confirmare, unitățile fizice (cu codul lor intern de inventar și numărul de serie de fabrică) sunt asociate automat în mod tranzacțional pe rezervarea respectivă, trecând în starea `in_chirie`.”

---

### Întrebarea 2: Ce se întâmplă când un client returnează un echipament cu zgârieturi, lovituri sau accesorii lipsă?

**Andrei Popescu (Operator Ghișeu):**  
„La returnare (Check-in), inspectăm riguros sticla lentilelor, senzorul camerei și integritatea carcasei. Dacă descoperim, de exemplu, că elementul frontal al unui obiectiv Sony 24-70 GM II este zgâriat sau că lipsește un cablu audio XLR, nu ne mai bazăm doar pe simple note text scrise pe hârtie.

Deschidem formularul de recepție pe rezervarea respectivă, comutăm starea pe `Accesorii lipsă / Daune parțiale` și activăm butonul `+ Încarcă Poză în S3`. Folosim o tabletă de la ghișeu sau telefonul mobil, facem fotografii macro clare ale zgârieturii și le trimitem direct în bucket-ul nostru S3 `rentcam-media`. Sistemul validează automat fișierul (acceptă doar JPEG/PNG/WebP/AVIF reale prin magic bytes), îi generează o miniatură WebP optimizată și o atașează la fișa de incident.

În funcție de grila noastră comercială (ex: 15% reținere pentru zgârieturi sau 20% pentru încărcător lipsă), sistemul calculează automat în bani întregi suma ce va fi reținută din depozit, restituindu-i clientului diferența. Unitatea fizică respectivă este marcată automat de sistem cu statusul `mentenanta`, ieșind din stocul disponibil până când este trimisă la service sau cosmetizată.”

---

### Întrebarea 3: Cum gestionați situația frecventă a comenzilor mari cu multiple echipamente când clientul returnează doar o parte din ele? (Returnare Parțială)

**Andrei Popescu (Operator Ghișeu):**  
„Asta se întâmplă frecvent la producțiile video! De exemplu, un studio închiriază pentru o săptămână o cameră Sony FX3, un obiectiv 24-70 și 3 microfoane Shure SM7B. După 3 zile au terminat podcastul și vin la ghișeu să lase cele 3 microfoane pentru a nu le mai purta grija, dar păstrează camera și obiectivul pentru filmările de teren până la sfârșitul săptămânii.

Sistemul nostru permite **Returnarea Parțială**: în loc de o închidere forțată «totul sau nimic», selectăm individual unitățile fizice predate la tejghea (`RC-MIC-001`, `RC-MIC-002`, `RC-MIC-003`). Microfoanele revin imediat în stoc cu statusul `disponibil` pentru alți clienți, garanția aferentă lor este parțial eliberată în bani întregi, iar comanda rămâne în continuare activă (`predata`) pentru camera și obiectivul care se află încă în custodia clientului.”

---

### Întrebarea 4: Ce reguli aveți pentru întârzieri (2 ore vs. 2 zile) și cum vă ajută platforma software?

**Andrei Popescu (Operator Ghișeu):**  
„Înainte era un coșmar să calculăm manual penalizările și să sunăm clienții. Acum totul este automatizat printr-un job de fundal care rulează la fiecare 15 minute:
- Dacă un client întârzie între 1 și 23 de ore (fără să ne anunțe în prealabil), i se percepe o taxă orară calculată ca 10% din valoarea chiriei pe o zi per oră.
- Dacă depășește ziua de predare (ex: 1 sau 2 zile întârziere), taxa devine 150% (1.5x) din tariful zilnic pentru fiecare zi de întârziere, deoarece ne blochează alți clienți care aveau rezervări pe aceleași unități fizice.
- Foarte important: penalizarea este plafonată automat la nivelul garanției totale depuse de client, eliminând disputele fără sfârșit.

În plus, serverul trimite instantaneu un e-mail automat de avertizare prin serviciul Mailpit/SMTP și salvează notificarea în contul clientului, astfel încât clientul știe în timp real suma acumulată și este încurajat să revină de urgență la ghișeu.”

---

### Întrebarea 5: De ce este esențial pachetul promoțional de weekend și fereastra de mentenanță?

**Andrei Popescu (Operator Ghișeu):**  
„În industria media, majoritatea evenimentelor (nunți, concerte, filmări de scurt-metraje) au loc sâmbătă și duminică. Dacă le-am taxa ca 3 zile individuale (vineri, sâmbătă, duminică), clienții ar alege alte studiouri. Pachetul Weekend (Vineri 16:00 – Luni 11:00) la tarif de doar 1.5x 24h este cel mai popular serviciu al nostru.

Iar între predarea de luni dimineață și următoarea închiriere avem nevoie de o fereastră de mentenanță și curățare: verificăm praful pe senzorul camerei, suflăm lentilele cu pompă optică și punem toți acumulatorii la încărcat în docurile rapide. Fără aceste verificări, reputația RentCam ar avea de suferit.”

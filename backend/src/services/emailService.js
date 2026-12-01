// backend/src/services/emailService.js
// Serviciu de trimitere notificări prin e-mail (Nodemailer + Mailpit SMTP)
// Salvare sincronă în tabela `notificari` din MySQL și fallback silențios dacă SMTP nu răspunde.

const nodemailer = require('nodemailer');
const pool = require('../db');

const SMTP_HOST = process.env.SMTP_HOST || 'mailpit';
const SMTP_PORT = parseInt(process.env.SMTP_PORT || '1025', 10);
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASS = process.env.SMTP_PASS || '';
const SMTP_FROM = process.env.SMTP_FROM || 'RentCam Studio <noreply@rentcam.ro>';

// Transporter Nodemailer configurat pentru Mailpit / SMTP
let transporter = null;

function getTransporter() {
  if (!transporter) {
    const authConfig = SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined;
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: authConfig,
      connectionTimeout: 4000,
      greetingTimeout: 4000,
      socketTimeout: 5000
    });
  }
  return transporter;
}

/**
 * Salvează notificarea în tabela `notificari` din baza de date
 */
async function salveazaNotificareInDb({ utilizatorId, tip, titlu, mesaj, rezervareId = null }) {
  try {
    // Verificăm dacă tabela `notificari` există (sau o creăm la runtime dacă e cazul)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS \`notificari\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`utilizator_id\` INT NOT NULL,
        \`rezervare_id\` INT NULL,
        \`tip\` VARCHAR(50) NOT NULL,
        \`titlu\` VARCHAR(255) NOT NULL,
        \`mesaj\` TEXT NOT NULL,
        \`citit\` TINYINT(1) NOT NULL DEFAULT 0,
        \`creat_la\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX \`idx_notificari_utilizator\` (\`utilizator_id\`),
        INDEX \`idx_notificari_rezervare\` (\`rezervare_id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [res] = await pool.query(
      `INSERT INTO notificari (utilizator_id, rezervare_id, tip, titlu, mesaj, citit)
       VALUES (?, ?, ?, ?, ?, 0)`,
      [utilizatorId, rezervareId, tip, titlu, mesaj]
    );
    return res.insertId;
  } catch (err) {
    console.error('[EmailService] Eroare la salvarea notificării în DB:', err.message);
    return null;
  }
}

/**
 * Trimite un e-mail HTML curat și salvează notificarea în baza de date.
 * Fallback silențios: dacă SMTP e indisponibil, notificarea în DB rămâne salvată și aplicația nu crapă.
 */
async function trimiteNotificare({
  destinatarEmail,
  utilizatorId,
  rezervareId = null,
  tip = 'general',
  subiect,
  titlu,
  continutHtml,
  textFallback
}) {
  console.log(`[EmailService] Procesare notificare '${tip}' pentru ${destinatarEmail}...`);

  // 1. Salvare în DB
  if (utilizatorId) {
    const textCurat = textFallback || titlu || subiect;
    await salveazaNotificareInDb({
      utilizatorId,
      rezervareId,
      tip,
      titlu: titlu || subiect,
      mesaj: textCurat
    });
  }

  // 2. Trimitere e-mail via SMTP Mailpit
  try {
    const client = getTransporter();

    const templateHtml = `
      <!DOCTYPE html>
      <html lang="ro">
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F8FAFC; color: #1E293B; margin: 0; padding: 20px; }
          .container { max-width: 600px; margin: 0 auto; background: #FFFFFF; border-radius: 12px; border: 1px solid #E2E8F0; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
          .header { background: linear-gradient(135deg, #0F172A 0%, #1E293B 100%); padding: 24px; text-align: center; color: #FFFFFF; }
          .header h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 0.5px; }
          .header .brand { color: #F97316; font-size: 13px; text-transform: uppercase; font-weight: 700; margin-bottom: 6px; }
          .content { padding: 28px 24px; line-height: 1.6; font-size: 14px; }
          .footer { background: #F1F5F9; padding: 16px; text-align: center; font-size: 12px; color: #64748B; border-top: 1px solid #E2E8F0; }
          .btn { display: inline-block; padding: 10px 20px; background: #E11D48; color: #FFFFFF; text-decoration: none; border-radius: 6px; font-weight: 700; margin-top: 12px; }
          .badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: 700; }
          .badge-info { background: #E0F2FE; color: #0369A1; }
          .badge-warning { background: #FEF3C7; color: #B45309; }
          .badge-danger { background: #FEE2E2; color: #B91C1C; }
          .box-summary { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 14px; margin: 16px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="brand">RentCam Studio SRL • Ghișeu & Închirieri</div>
            <h1>${titlu || subiect}</h1>
          </div>
          <div class="content">
            ${continutHtml}
          </div>
          <div class="footer">
            RentCam Studio SRL • Str. Calea Dumbrăvii nr. 34, 550378 Sibiu • Suport: +40 722 000 111<br>
            Acest mesaj este generat automat de sistemul de gestiune a rezervărilor.
          </div>
        </div>
      </body>
      </html>
    `;

    const info = await client.sendMail({
      from: SMTP_FROM,
      to: destinatarEmail,
      subject: `[RentCam] ${subiect}`,
      text: textFallback || titlu || subiect,
      html: templateHtml
    });

    console.log(`[EmailService] E-mail trimis cu succes către ${destinatarEmail}. MessageID: ${info.messageId}`);
    return { succes: true, messageId: info.messageId };
  } catch (err) {
    console.warn(`[EmailService] Atenție: E-mailul către ${destinatarEmail} nu a putut fi trimis prin SMTP (${err.message}). Notificarea a fost totuși salvată în DB.`);
    return { succes: false, eroare: err.message };
  }
}

/**
 * Notificare la Confirmarea unei rezervări noi
 */
async function notificaConfirmareRezervare({ client, rezervare, articole = [] }) {
  const listaArticoleHtml = articole.map(a => `
    <li><strong>${a.nume || a.echipament_nume}</strong> (cantitate: ${a.cantitate}) — ${a.pret_unitar} RON</li>
  `).join('');

  const html = `
    <p>Bună ziua, <strong>${client.nume_complet || 'Stimate Client'}</strong>,</p>
    <p>Rezervarea dumneavoastră <strong>#${rezervare.cod_rezervare}</strong> a fost confirmată cu succes în sistemul RentCam.</p>
    <div class="box-summary">
      <p><strong>Perioadă închiriere:</strong> ${rezervare.data_ridicare} &rarr; ${rezervare.data_predare}</p>
      <p><strong>Total chirie:</strong> ${rezervare.total_chirie} RON</p>
      <p><strong>Total garanție:</strong> ${rezervare.total_garantie} RON</p>
      <p><strong>Echipamente rezervate:</strong></p>
      <ul>${listaArticoleHtml}</ul>
    </div>
    <p>Vă așteptăm la sediul nostru pentru inspecția kit-ului de accesorii și predarea echipamentului.</p>
  `;

  return await trimiteNotificare({
    destinatarEmail: client.email,
    utilizatorId: client.id,
    rezervareId: rezervare.id,
    tip: 'confirmare_rezervare',
    subiect: `Confirmare rezervare #${rezervare.cod_rezervare}`,
    titlu: `Rezervarea ta #${rezervare.cod_rezervare} a fost confirmată`,
    continutHtml: html,
    textFallback: `Rezervarea #${rezervare.cod_rezervare} a fost confirmată. Total chirie: ${rezervare.total_chirie} RON.`
  });
}

/**
 * Notificare la Predare / Retur / Raport Daună
 */
async function notificaPredareRetur({ client, rezervare, actiune, detalii = {} }) {
  let titlu = '';
  let subiect = '';
  let text = '';
  let continutHtml = '';

  if (actiune === 'predare') {
    subiect = `Echipamente predate la ghișeu #${rezervare.cod_rezervare}`;
    titlu = `Echipamentele au fost predate`;
    continutHtml = `
      <p>Bună ziua, <strong>${client.nume_complet}</strong>,</p>
      <p>Echipamentele aferente rezervării <strong>#${rezervare.cod_rezervare}</strong> au fost verificate și predate cu succes la ghișeu.</p>
      <div class="box-summary">
        <p><strong>Unități fizice alocate:</strong> ${detalii.seriiAlocate ? detalii.seriiAlocate.join(', ') : 'Conform fișă predare'}</p>
        <p><strong>Termen returnare:</strong> ${rezervare.data_predare}</p>
      </div>
      <p>Vă rugăm să respectați checklist-ul de accesorii primit la predare.</p>
    `;
    text = `Echipamentele din comanda #${rezervare.cod_rezervare} au fost predate la ghișeu.`;
  } else if (actiune === 'retur_partial') {
    subiect = `Recepție retur parțial #${rezervare.cod_rezervare}`;
    titlu = `Returnare parțială înregistrată`;
    continutHtml = `
      <p>Bună ziua, <strong>${client.nume_complet}</strong>,</p>
      <p>Au fost recepționate la ghișeu o parte din unitățile fizice din comanda <strong>#${rezervare.cod_rezervare}</strong>.</p>
      <div class="box-summary">
        <p><strong>Unități returnate:</strong> ${detalii.unitatiReturnate ? detalii.unitatiReturnate.join(', ') : '-'}</p>
        <p><strong>Unități rămase în custodie:</strong> ${detalii.unitatiRamase ? detalii.unitatiRamase.join(', ') : '-'}</p>
        <p><strong>Garanție deblocată parțial:</strong> ${detalii.garantieRambursata || 0} RON</p>
      </div>
    `;
    text = `A fost înregistrat un retur parțial pentru rezervarea #${rezervare.cod_rezervare}.`;
  } else {
    // retur final / complet
    subiect = `Recepție retur finalizată #${rezervare.cod_rezervare}`;
    titlu = `Returnare recepționată la ghișeu`;
    const dauneHtml = detalii.daunaConstatata
      ? `<div style="background:#FEE2E2;border:1px solid #FECACA;border-radius:6px;padding:12px;margin:10px 0;">
           <strong style="color:#B91C1C;">Raport Daună / Accesorii lipsă:</strong>
           <p style="margin:4px 0 0;">${detalii.observatiiDauna || 'Constatare daune'}</p>
           <p style="margin:4px 0 0;"><strong>Suma reținută din garanție:</strong> ${detalii.sumaRetinuta || 0} RON</p>
           ${detalii.pozeDauna && detalii.pozeDauna.length > 0 ? `<p><strong>Fotografii doveditoare:</strong> ${detalii.pozeDauna.length} atașate</p>` : ''}
         </div>`
      : `<p style="color:#15803D;"><strong>Toate echipamentele și accesoriile au fost returnate în stare impecabilă.</strong></p>`;

    continutHtml = `
      <p>Bună ziua, <strong>${client.nume_complet}</strong>,</p>
      <p>Recepția echipamentelor pentru rezervarea <strong>#${rezervare.cod_rezervare}</strong> a fost finalizată.</p>
      <div class="box-summary">
        ${dauneHtml}
        <p><strong>Garanție rambursată:</strong> ${detalii.garantieRambursata !== undefined ? detalii.garantieRambursata : rezervare.total_garantie} RON</p>
      </div>
      <p>Vă mulțumim că ați ales RentCam Studio!</p>
    `;
    text = `Recepția echipamentelor pentru comanda #${rezervare.cod_rezervare} a fost finalizată.`;
  }

  return await trimiteNotificare({
    destinatarEmail: client.email,
    utilizatorId: client.id,
    rezervareId: rezervare.id,
    tip: `predare_retur_${actiune}`,
    subiect,
    titlu,
    continutHtml,
    textFallback: text
  });
}

/**
 * Formatează o dată (Date sau YYYY-MM-DD) în format românesc DD.MM.YYYY, HH:mm
 */
function formateazaDataOraRomana(valoare, oraImplicita = '18:00') {
  if (!valoare) return '-';
  let an, luna, zi, oraStr = oraImplicita;
  if (valoare instanceof Date) {
    an = valoare.getFullYear();
    luna = String(valoare.getMonth() + 1).padStart(2, '0');
    zi = String(valoare.getDate()).padStart(2, '0');
    const h = valoare.getHours();
    const m = valoare.getMinutes();
    if (h !== 0 || m !== 0) {
      oraStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  } else {
    const str = String(valoare).trim();
    const matchIso = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (matchIso) {
      an = matchIso[1];
      luna = matchIso[2];
      zi = matchIso[3];
      if (matchIso[4] && matchIso[5]) {
        oraStr = `${matchIso[4]}:${matchIso[5]}`;
      }
    } else {
      const parsed = new Date(str);
      if (isNaN(parsed.getTime())) return str;
      return formateazaDataOraRomana(parsed, oraImplicita);
    }
  }
  return `${zi}.${luna}.${an}, ${oraStr}`;
}

/**
 * Notificare automată pentru întârziere (Late fee)
 */
async function notificaIntarziere({ client, rezervare, calculIntarziere }) {
  const termenFormatat = formateazaDataOraRomana(rezervare.data_predare, '18:00');
  const taxaBani = Number.isInteger(calculIntarziere.taxaBani)
    ? calculIntarziere.taxaBani
    : Math.round(Number(calculIntarziere.taxaRon || 0) * 100);
  const taxaAfisata = (taxaBani / 100).toFixed(2);

  const html = `
    <p>Bună ziua, <strong>${client.nume_complet}</strong>,</p>
    <p style="color:#DC2626;font-weight:700;">Termenul de returnare pentru rezervarea #${rezervare.cod_rezervare} a fost depășit!</p>
    <div class="box-summary" style="border-left: 4px solid #DC2626;">
      <p><strong>Termen returnare depășit:</strong> ${termenFormatat}</p>
      <p><strong>Întârziere calculată:</strong> ${calculIntarziere.zileIntarziere} zile și ${calculIntarziere.oreIntarziere} ore</p>
      <p><strong>Taxă de întârziere aplicată:</strong> <span style="font-size:16px;color:#DC2626;font-weight:800;">${taxaAfisata} RON</span></p>
      ${calculIntarziere.estePlafonat ? '<p style="color:#B45309;font-size:12px;">(Taxa a fost plafonată la valoarea garanției constituite)</p>' : ''}
    </div>
    <p>Vă rugăm să contactați urgent ghișeul RentCam sau să vă prezentați pentru predarea imediată a echipamentelor.</p>
  `;

  return await trimiteNotificare({
    destinatarEmail: client.email,
    utilizatorId: client.id,
    rezervareId: rezervare.id,
    tip: 'intarziere_termen',
    subiect: `AVERTIZARE: Întârziere returnare echipamente #${rezervare.cod_rezervare}`,
    titlu: `Termen returnare depășit #${rezervare.cod_rezervare}`,
    continutHtml: html,
    textFallback: `Termenul (${termenFormatat}) pentru rezervarea #${rezervare.cod_rezervare} a fost depășit. Taxă calculată: ${taxaAfisata} RON.`
  });
}

/**
 * Trimite e-mail de resetare a parolei (link valabil 30 de minute).
 * Nu salvează link-ul cu token în tabela `notificari` din motive de securitate.
 */
async function notificaResetareParola({ email, numeComplet, linkResetare }) {
  const html = `
    <p>Bună ziua, <strong>${numeComplet || 'Utilizator RentCam'}</strong>,</p>
    <p>Am primit o solicitare de resetare a parolei pentru contul tău RentCam (<strong>${email}</strong>).</p>
    <div class="box-summary">
      <p>Apasă butonul de mai jos pentru a seta o parolă nouă. Link-ul este valabil <strong>30 de minute</strong>.</p>
      <p style="text-align:center;margin:16px 0;">
        <a href="${linkResetare}" class="btn" style="color:#FFFFFF;">Resetează parola</a>
      </p>
      <p style="font-size:12px;color:#64748B;word-break:break-all;">
        Dacă butonul nu funcționează, copiază și lipește acest link în browser:<br>
        <a href="${linkResetare}">${linkResetare}</a>
      </p>
    </div>
    <p style="font-size:12px;color:#64748B;">Dacă nu ai solicitat resetarea parolei, poți ignora acest mesaj.</p>
  `;

  return await trimiteNotificare({
    destinatarEmail: email,
    utilizatorId: null,
    tip: 'resetare_parola',
    subiect: 'Resetare parolă cont RentCam',
    titlu: 'Solicitare resetare parolă',
    continutHtml: html,
    textFallback: `Resetează parola accesând link-ul (valabil 30 minute): ${linkResetare}`
  });
}

module.exports = {
  trimiteNotificare,
  salveazaNotificareInDb,
  notificaConfirmareRezervare,
  notificaPredareRetur,
  notificaIntarziere,
  notificaResetareParola
};

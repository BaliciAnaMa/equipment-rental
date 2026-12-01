import { cereConfirmare } from "../components/dialogHelper";
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi } from '../api/client';
import AdminNavigation from '../components/AdminNavigation';
import ReputatieBadge from '../components/ReputatieBadge';
import { formateazaNumarComenzi } from '../utils/formatare';

export default function AdminUtilizatoriPage({ utilizatorCurent }) {
  const navigate = useNavigate();

  const [utilizatori, setUtilizatori] = useState([]);
  const [seIncarca, setSeIncarca] = useState(true);
  const [eroare, setEroare] = useState('');
  const [mesajSucces, setMesajSucces] = useState('');

  // Filtre
  const [filtruRol, setFiltruRol] = useState('toate');
  const [termenCautare, setTermenCautare] = useState('');
  const [actualizareInCursId, setActualizareInCursId] = useState(null);

  // Verificare acces
  useEffect(() => {
    if (!utilizatorCurent) {
      navigate('/login');
      return;
    }
    if (utilizatorCurent.rol !== 'admin') {
      navigate('/');
    }
  }, [utilizatorCurent, navigate]);

  // Încărcare utilizatori
  const incarcaUtilizatori = async () => {
    try {
      setSeIncarca(true);
      setEroare('');
      const res = await adminApi.listaUtilizatori();
      setUtilizatori(res.utilizatori || []);
    } catch (err) {
      console.error('Eroare la încărcarea utilizatorilor:', err);
      setEroare(err.message || 'Nu s-a putut încărca lista utilizatorilor.');
    } finally {
      setSeIncarca(false);
    }
  };

  useEffect(() => {
    if (utilizatorCurent && utilizatorCurent.rol === 'admin') {
      incarcaUtilizatori();
    }
  }, [utilizatorCurent]);

  // Modificare rol utilizator cu confirmare și salvare imediată
  const handleSchimbaRol = async (user, rolNou) => {
    if (user.rol === rolNou) return;

    if (Number(user.id) === Number(utilizatorCurent?.id)) {
      setEroare('Nu îți poți schimba propriul rol de administrator din motive de securitate!');
      return;
    }

    const esteIntern = (user.email || '').trim().toLowerCase().endsWith('@rentcam.ro');
    if (esteIntern && rolNou === 'client') {
      setEroare('Conturile interne (@rentcam.ro) nu pot primi rolul de client.');
      return;
    }
    if (!esteIntern && (rolNou === 'operator' || rolNou === 'admin')) {
      setEroare('Rolurile interne (operator / admin) pot fi atribuite exclusiv conturilor @rentcam.ro.');
      return;
    }

    const okRol = await cereConfirmare({
      title: "Schimbare rol utilizator",
      message: `Ești sigur că vrei să schimbi rolul utilizatorului ${user.nume_complet} din '${user.rol}' în '${rolNou}'?`,
      confirmLabel: "Schimbă rolul",
      variant: "primary"
    });
    if (!okRol) return;

    try {
      setActualizareInCursId(user.id);
      setEroare('');
      const res = await adminApi.schimbaRolUtilizator(user.id, rolNou);
      setMesajSucces(res.mesaj || `Rolul utilizatorului ${user.nume_complet} a fost actualizat la '${rolNou}'.`);
      await incarcaUtilizatori();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      console.error('Eroare la schimbarea rolului:', err);
      setEroare(err.message || 'Eroare la actualizarea rolului.');
    } finally {
      setActualizareInCursId(null);
    }
  };

  // Aprobare cont intern aflat în așteptare (aprobat = 0 -> 1)
  const handleAprobaCont = async (user) => {
    try {
      setActualizareInCursId(user.id);
      setEroare('');
      const res = await adminApi.aprobaUtilizator(user.id);
      setMesajSucces(res.mesaj || `Contul utilizatorului ${user.nume_complet} a fost aprobat.`);
      await incarcaUtilizatori();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      console.error('Eroare la aprobarea contului:', err);
      setEroare(err.message || 'Eroare la aprobarea contului.');
    } finally {
      setActualizareInCursId(null);
    }
  };

  // Revocare acces operator aprobat (aprobat = 1 -> 0)
  const handleRevocaOperator = async (user) => {
    const ok = await cereConfirmare({
      title: "Revocare acces operator",
      message: `Ești sigur că vrei să revoci accesul de operator pentru ${user.nume_complet}? Contul va trece în așteptare și nu se va mai putea autentifica în panoul Operator.`,
      confirmLabel: "Revocă accesul",
      variant: "danger"
    });
    if (!ok) return;

    try {
      setActualizareInCursId(user.id);
      setEroare('');
      const res = await adminApi.revocaOperator(user.id);
      setMesajSucces(res.mesaj || `Accesul de operator pentru ${user.nume_complet} a fost revocat.`);
      await incarcaUtilizatori();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      setEroare(err.message || 'Eroare la revocarea accesului.');
    } finally {
      setActualizareInCursId(null);
    }
  };

  // Respingere cerere sau ștergere cont utilizator/operator
  const handleStergeUtilizator = async (user, esteRespingere = false) => {
    const ok = await cereConfirmare({
      title: esteRespingere ? "Respingere cont operator" : "Ștergere cont utilizator",
      message: esteRespingere
        ? `Ești sigur că vrei să respingi și să ștergi cererea contului ${user.nume_complet} (${user.email})?`
        : `Ești sigur că vrei să ștergi contul utilizatorului ${user.nume_complet} (${user.email})?`,
      confirmLabel: esteRespingere ? "Respinge și șterge" : "Șterge contul",
      variant: "danger"
    });
    if (!ok) return;

    try {
      setActualizareInCursId(user.id);
      setEroare('');
      const res = await adminApi.stergeUtilizator(user.id);
      setMesajSucces(res.mesaj || `Contul ${user.nume_complet} a fost eliminat.`);
      await incarcaUtilizatori();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      setEroare(err.message || 'Eroare la ștergerea contului.');
    } finally {
      setActualizareInCursId(null);
    }
  };

  // Adăugare / Scoatere din Blacklist (inclusiv Blacklist automat)
  const handleToggleBlacklist = async (user) => {
    const esteInBlacklist = user.reputatie === 'blacklist' || Number(user.blacklisted ?? 0) === 1;
    let motiv = null;

    if (esteInBlacklist) {
      const ok = await cereConfirmare({
        title: "Scoatere din Blacklist",
        message: `Ești sigur că vrei să scoți clientul ${user.nume_complet} din Blacklist? Restricția va fi ridicată imediat.`,
        confirmLabel: "Scoate din Blacklist",
        variant: "success"
      });
      if (!ok) return;
    } else {
      const raspuns = await cereConfirmare({
        title: "Adăugare în Blacklist",
        message: `Clientul ${user.nume_complet} nu va mai putea plasa rezervări noi până la ridicarea restricției.`,
        showInput: true,
        inputLabel: "Motivul adăugării în Blacklist (opțional)",
        inputPlaceholder: "Ex: Istoric neconform / daune sau anulări repetate",
        defaultValue: "Istoric neconform / daune sau anulări repetate",
        confirmLabel: "Adaugă în Blacklist",
        variant: "danger"
      });
      if (raspuns === null) return;
      motiv = raspuns.trim();
    }

    try {
      setActualizareInCursId(user.id);
      setEroare('');
      const res = await adminApi.actualizeazaBlacklist(user.id, !esteInBlacklist, motiv);
      setMesajSucces(res.mesaj || 'Statusul Blacklist a fost actualizat.');
      await incarcaUtilizatori();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      console.error('Eroare la actualizarea blacklist:', err);
      setEroare(err.message || 'Eroare la actualizarea statusului Blacklist.');
    } finally {
      setActualizareInCursId(null);
    }
  };

  // KPI-uri
  const totalConturi = utilizatori.length;
  const totalClienti = utilizatori.filter((u) => u.rol === 'client').length;
  const totalOperatori = utilizatori.filter((u) => u.rol === 'operator').length;
  const totalAdmini = utilizatori.filter((u) => u.rol === 'admin').length;
  const totalInAsteptare = utilizatori.filter((u) => Number(u.aprobat) === 0).length;

  // Filtrare tabel
  const utilizatoriFiltrati = utilizatori.filter((u) => {
    const q = termenCautare.toLowerCase().trim();
    const potrivesteRol =
      filtruRol === 'toate' ||
      (filtruRol === 'in_asteptare' ? Number(u.aprobat) === 0 : u.rol === filtruRol);
    const potrivesteCautare =
      !q ||
      u.nume_complet?.toLowerCase().includes(q) ||
      u.email?.toLowerCase().includes(q) ||
      u.telefon?.toLowerCase().includes(q) ||
      u.nume_companie?.toLowerCase().includes(q);

    return potrivesteRol && potrivesteCautare;
  });

  // Generare inițiale pentru avatar
  const obtineInitiale = (nume) => {
    if (!nume) return 'U';
    const parti = nume.trim().split(/\s+/);
    if (parti.length >= 2) {
      return `${parti[0][0]}${parti[1][0]}`.toUpperCase();
    }
    return nume.slice(0, 2).toUpperCase();
  };

  // Paleta caldă RentCam pentru roluri
  const obtineStilRol = (rol) => {
    switch (rol) {
      case 'admin':
        return { bg: '#FEF2F2', color: '#B91C1C', border: '#FECACA', label: 'Administrator' };
      case 'operator':
        return { bg: '#FFF7ED', color: '#C2410C', border: '#FED7AA', label: 'Operator Ghișeu' };
      case 'client':
      default:
        return { bg: '#FFFBEB', color: '#B45309', border: '#FDE68A', label: 'Client RentCam' };
    }
  };

  // Formatare dată
  const formateazaData = (dataStr) => {
    if (!dataStr) return '-';
    const d = new Date(dataStr);
    return d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  return (
    <div style={styles.page}>
      {/* Sub-navigație caldă RentCam */}
      <AdminNavigation
        utilizatorCurent={utilizatorCurent}
        titlu="2. Gestiune Utilizatori & Roluri"
        subtitlu="Administrarea conturilor de clienți, operatori de ghișeu și niveluri de securitate în platformă."
        onRefresh={incarcaUtilizatori}
        seIncarca={seIncarca}
      />

      {/* Mesaje alertă */}
      {mesajSucces && (
        <div style={styles.successBanner}>
          <span style={styles.bannerIcon}>✅</span>
          <span>{mesajSucces}</span>
        </div>
      )}
      {eroare && (
        <div style={styles.errorBanner}>
          <span style={styles.bannerIcon}>⚠️</span>
          <span>{eroare}</span>
        </div>
      )}

      {/* KPI-uri Utilizatori calde */}
      <div style={styles.kpiGrid}>
        <div style={{ ...styles.kpiCard, borderColor: '#FED7AA', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>TOTAL CONTURI</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF7ED', color: '#EA580C' }}>MEMBRI</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#0F172A' }}>{totalConturi}</div>
          <div style={styles.kpiFooter}>Utilizatori înregistrați în sistem</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#FDE68A', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>CLIENȚI RENTCAM</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFFBEB', color: '#D97706' }}>ÎNCHIRIERI</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#D97706' }}>{totalClienti}</div>
          <div style={styles.kpiFooter}>Conturi cu permisiuni de închiriere</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#FED7AA', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>OPERATORI GHIȘEU</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF7ED', color: '#EA580C' }}>GHIȘEU</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#EA580C' }}>{totalOperatori}</div>
          <div style={styles.kpiFooter}>Validare comenzi, predare și retur</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#FECDD3', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>ADMINISTRATORI</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF1F2', color: '#E11D48' }}>SECURITY</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#E11D48' }}>{totalAdmini}</div>
          <div style={styles.kpiFooter}>Acces complet configurare & rapoarte</div>
        </div>
      </div>

      {/* Filtre și căutare — Bară largă și proporționată */}
      <div style={styles.filterCard}>
        <div style={styles.filterRow}>
          <div style={styles.searchWrapper}>
            <span style={styles.searchIcon}>🔍</span>
            <input
              type="text"
              placeholder="Caută utilizator după nume, email, companie sau telefon..."
              value={termenCautare}
              onChange={(e) => setTermenCautare(e.target.value)}
              style={styles.searchInput}
            />
            {termenCautare && (
              <button onClick={() => setTermenCautare('')} style={styles.clearSearchBtn} title="Șterge căutarea">✕</button>
            )}
          </div>

          <select
            value={filtruRol}
            onChange={(e) => setFiltruRol(e.target.value)}
            style={styles.roleSelect}
          >
            <option value="toate">Toate Rolurile ({utilizatori.length})</option>
            {totalInAsteptare > 0 && (
              <option value="in_asteptare">În așteptare aprobare ({totalInAsteptare})</option>
            )}
            <option value="client">Clienți ({totalClienti})</option>
            <option value="operator">Operatori ({totalOperatori})</option>
            <option value="admin">Administratori ({totalAdmini})</option>
          </select>
        </div>
      </div>

      {/* Tabel Utilizatori — Responsive cu scroll orizontal sigur pe ecrane înguste */}
      <div style={styles.tableCard}>
        {seIncarca && utilizatori.length === 0 ? (
          <div style={styles.emptyState}>Se încarcă lista de utilizatori...</div>
        ) : utilizatoriFiltrati.length === 0 ? (
          <div style={styles.emptyState}>
            Nu s-au găsit utilizatori conform criteriilor de căutare.
          </div>
        ) : (
          <div style={styles.tableScrollWrapper}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={{ ...styles.th, width: '48px', textAlign: 'center', paddingLeft: '14px' }}>Avatar</th>
                  <th style={styles.th}>Utilizator & Companie</th>
                  <th style={styles.th}>Contact & E-mail</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Data Înregistrării</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Rezervări</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Reputație</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Rol Curent</th>
                  <th style={{ ...styles.th, textAlign: 'right', minWidth: '250px', paddingRight: '16px', whiteSpace: 'nowrap' }}>Acțiuni & Rol</th>
                </tr>
              </thead>
              <tbody>
                {utilizatoriFiltrati.map((user) => {
                  const stilRol = obtineStilRol(user.rol);
                  const esteAdminCurent = Number(user.id) === Number(utilizatorCurent?.id);
                  const seModifica = actualizareInCursId === user.id;
                  const esteInAsteptare = Number(user.aprobat) === 0;
                  const esteIntern = (user.email || '').trim().toLowerCase().endsWith('@rentcam.ro');
                  const esteClient = user.rol === 'client';

                  return (
                    <tr key={user.id} style={{ ...styles.tr, backgroundColor: esteInAsteptare ? '#FFFBEB' : 'transparent' }}>
                      {/* Avatar cu inițiale calde */}
                      <td style={{ ...styles.td, textAlign: 'center', paddingLeft: '14px' }}>
                        <div style={{ ...styles.avatarBox, backgroundColor: stilRol.bg, color: stilRol.color, border: `1px solid ${stilRol.border}` }}>
                          {obtineInitiale(user.nume_complet)}
                        </div>
                      </td>

                      {/* Nume & Companie */}
                      <td style={styles.td}>
                        <div style={styles.userName}>
                          <span>{user.nume_complet}</span>
                          {esteAdminCurent && (
                            <span style={styles.currentAdminBadge}>Tu (Curent)</span>
                          )}
                        </div>
                        <div style={styles.userCompany}>
                          {user.nume_companie ? `🏢 ${user.nume_companie}` : 'Persoană fizică'}
                        </div>
                      </td>

                      {/* Email & Telefon */}
                      <td style={styles.td}>
                        <div style={styles.userEmail}>{user.email}</div>
                        <div style={styles.userPhone}>{user.telefon || 'Fără telefon'}</div>
                      </td>

                      {/* Data Înregistrării */}
                      <td style={{ ...styles.td, textAlign: 'center', color: '#64748B', fontSize: '12px', fontWeight: '600', whiteSpace: 'nowrap' }}>
                        {formateazaData(user.creat_la)}
                      </td>

                      {/* Rezervări */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <span style={styles.reservationsBadge}>
                          {formateazaNumarComenzi(user.total_rezervari)}
                        </span>
                      </td>

                      {/* Reputație Client (doar pentru rol === 'client') */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        {esteClient ? (
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                            <ReputatieBadge
                              reputatie={user.reputatie || 'nou'}
                              motivBlacklist={user.motiv_blacklist}
                            />
                            <div style={{ fontSize: '10px', color: '#64748B', fontWeight: '600', whiteSpace: 'nowrap' }}>
                              Returnate: {user.nr_returnate || 0} • Daune: {user.nr_daune || 0}
                            </div>
                            {user.reputatie === 'blacklist' && user.motiv_blacklist && (
                              <div style={{ fontSize: '10px', color: '#B91C1C', fontWeight: '700', maxWidth: '170px', lineHeight: 1.3 }}>
                                {user.motiv_blacklist}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={styles.internalStaffText}>Personal intern</span>
                        )}
                      </td>

                      {/* Rol Curent Badge */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                          <span style={{
                            ...styles.roleBadge,
                            backgroundColor: stilRol.bg,
                            color: stilRol.color,
                            border: `1px solid ${stilRol.border}`
                          }}>
                            {stilRol.label}
                          </span>
                          {esteInAsteptare && (
                            <span style={styles.pendingBadge}>În așteptare aprobare</span>
                          )}
                        </div>
                      </td>

                      {/* Selector inline pentru schimbarea rolului & acțiuni */}
                      <td style={{ ...styles.td, textAlign: 'right', paddingRight: '16px', whiteSpace: 'nowrap' }}>
                        {esteAdminCurent ? (
                          <span style={styles.selfProtectedText} title="Cont protejat">
                            🔒 Protejat (tu)
                          </span>
                        ) : (
                          <div style={styles.roleSelectorWrapper}>
                            {esteInAsteptare && (
                              <>
                                <button
                                  type="button"
                                  disabled={seModifica}
                                  onClick={() => handleAprobaCont(user)}
                                  style={{
                                    ...styles.approveBtn,
                                    opacity: seModifica ? 0.6 : 1,
                                    cursor: seModifica ? 'wait' : 'pointer'
                                  }}
                                >
                                  ✓ Aprobă
                                </button>
                                <button
                                  type="button"
                                  disabled={seModifica}
                                  onClick={() => handleStergeUtilizator(user, true)}
                                  style={{
                                    ...styles.blacklistBtn,
                                    opacity: seModifica ? 0.6 : 1,
                                    cursor: seModifica ? 'wait' : 'pointer'
                                  }}
                                  title="Respinge și șterge cererea"
                                >
                                  ✕ Respinge
                                </button>
                              </>
                            )}
                            <select
                              value={user.rol}
                              disabled={seModifica}
                              onChange={(e) => handleSchimbaRol(user, e.target.value)}
                              style={{
                                ...styles.inlineRoleSelect,
                                opacity: seModifica ? 0.6 : 1,
                                cursor: seModifica ? 'wait' : 'pointer'
                              }}
                            >
                              <option value="client" disabled={esteIntern}>
                                Client{esteIntern ? ' (doar extern)' : ''}
                              </option>
                              <option value="operator" disabled={!esteIntern}>
                                Operator{!esteIntern ? ' (doar @rentcam.ro)' : ''}
                              </option>
                              <option value="admin" disabled={!esteIntern}>
                                Admin{!esteIntern ? ' (doar @rentcam.ro)' : ''}
                              </option>
                            </select>
                            {!esteInAsteptare && user.rol === 'operator' && (
                              <>
                                <button
                                  type="button"
                                  disabled={seModifica}
                                  onClick={() => handleRevocaOperator(user)}
                                  style={{
                                    ...styles.blacklistBtn,
                                    opacity: seModifica ? 0.6 : 1,
                                    cursor: seModifica ? 'wait' : 'pointer'
                                  }}
                                  title="Scoate operatorul din rolul activ (trece în așteptare)"
                                >
                                  Revocă acces
                                </button>
                                <button
                                  type="button"
                                  disabled={seModifica}
                                  onClick={() => handleStergeUtilizator(user, false)}
                                  style={{
                                    ...styles.blacklistBtn,
                                    opacity: seModifica ? 0.6 : 1,
                                    cursor: seModifica ? 'wait' : 'pointer'
                                  }}
                                  title="Șterge contul operatorului"
                                >
                                  Șterge
                                </button>
                              </>
                            )}
                            {esteClient && (() => {
                              const esteInBlacklist = user.reputatie === 'blacklist' || Number(user.blacklisted ?? 0) === 1;
                              return (
                                <button
                                  type="button"
                                  disabled={seModifica}
                                  onClick={() => handleToggleBlacklist(user)}
                                  style={{
                                    ...(esteInBlacklist ? styles.unblacklistBtn : styles.blacklistBtn),
                                    opacity: seModifica ? 0.6 : 1,
                                    cursor: seModifica ? 'wait' : 'pointer'
                                  }}
                                  title={esteInBlacklist ? 'Scoate din Blacklist' : 'Adaugă în Blacklist'}
                                >
                                  {esteInBlacklist ? 'Scoate din Blacklist' : 'Adaugă în Blacklist'}
                                </button>
                              );
                            })()}
                            {seModifica && <span style={styles.spinnerIcon}>⏳</span>}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    maxWidth: '1440px',
    margin: '0 auto',
    padding: '24px 20px 60px',
    color: '#0F172A',
    fontFamily: 'inherit'
  },
  successBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#DCFCE7',
    border: '1.5px solid #86EFAC',
    color: '#15803D',
    padding: '12px 18px',
    borderRadius: 'var(--radius-md, 10px)',
    fontSize: '13px',
    fontWeight: '700',
    marginBottom: '20px'
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#FEE2E2',
    border: '1.5px solid #FCA5A5',
    color: '#B91C1C',
    padding: '12px 18px',
    borderRadius: 'var(--radius-md, 10px)',
    fontSize: '13px',
    fontWeight: '700',
    marginBottom: '20px'
  },
  bannerIcon: {
    fontSize: '16px'
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
    gap: '16px',
    marginBottom: '24px'
  },
  kpiCard: {
    borderRadius: 'var(--radius-lg, 12px)',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    padding: '18px 20px',
    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))',
    transition: 'all 0.15s ease'
  },
  kpiHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '8px'
  },
  kpiTitle: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: '0.04em'
  },
  kpiBadge: {
    fontSize: '10px',
    fontWeight: '800',
    padding: '2px 8px',
    borderRadius: 'var(--radius-full, 9999px)'
  },
  kpiValue: {
    fontSize: '30px',
    fontWeight: '900',
    letterSpacing: '-1px',
    lineHeight: 1.1,
    marginBottom: '6px'
  },
  kpiFooter: {
    fontSize: '11px',
    color: '#64748B',
    lineHeight: 1.3
  },
  filterCard: {
    backgroundColor: '#FFFFFF',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    borderRadius: 'var(--radius-lg, 12px)',
    padding: '16px 20px',
    marginBottom: '20px',
    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))'
  },
  filterRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap'
  },
  searchWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flex: '1 1 300px',
    minWidth: '260px'
  },
  searchIcon: {
    position: 'absolute',
    left: '14px',
    fontSize: '15px',
    color: '#94A3B8'
  },
  searchInput: {
    width: '100%',
    padding: '10px 38px 10px 40px',
    borderRadius: 'var(--radius-md, 8px)',
    border: '1.5px solid var(--color-border, #CBD5E1)',
    fontSize: '13px',
    fontWeight: '600',
    backgroundColor: '#FFFDF9',
    outline: 'none',
    color: '#0F172A'
  },
  clearSearchBtn: {
    position: 'absolute',
    right: '12px',
    background: 'none',
    border: 'none',
    color: '#94A3B8',
    cursor: 'pointer',
    fontWeight: '800',
    fontSize: '14px'
  },
  roleSelect: {
    width: 'auto',
    minWidth: '210px',
    padding: '10px 16px',
    borderRadius: 'var(--radius-md, 8px)',
    border: '1.5px solid var(--color-border, #CBD5E1)',
    fontSize: '13px',
    backgroundColor: '#FFFDF9',
    fontWeight: '700',
    color: '#334155',
    outline: 'none'
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    borderRadius: 'var(--radius-xl, 16px)',
    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))',
    overflow: 'hidden'
  },
  tableScrollWrapper: {
    width: '100%',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch'
  },
  emptyState: {
    padding: '48px',
    textAlign: 'center',
    color: '#64748B',
    fontSize: '14px'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '13px',
    textAlign: 'left'
  },
  tableHeadRow: {
    backgroundColor: '#FFFDF9',
    borderBottom: '1.5px solid var(--color-border, #E2E8F0)'
  },
  th: {
    padding: '12px 10px',
    fontSize: '11px',
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: '0.04em',
    textTransform: 'uppercase'
  },
  tr: {
    borderBottom: '1px solid #F1F5F9'
  },
  td: {
    padding: '12px 10px',
    verticalAlign: 'middle'
  },
  avatarBox: {
    width: '38px',
    height: '38px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: '900',
    fontSize: '13px',
    margin: '0 auto'
  },
  userName: {
    fontWeight: '800',
    color: '#0F172A',
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '6px'
  },
  currentAdminBadge: {
    backgroundColor: '#FFF1F2',
    color: '#E11D48',
    border: '1px solid #FECDD3',
    fontSize: '10px',
    padding: '1px 6px',
    borderRadius: '4px',
    fontWeight: '800',
    whiteSpace: 'nowrap'
  },
  userCompany: {
    fontSize: '12px',
    color: '#64748B',
    marginTop: '2px'
  },
  userEmail: {
    fontWeight: '700',
    color: '#334155',
    overflowWrap: 'anywhere',
    wordBreak: 'break-word'
  },
  userPhone: {
    fontSize: '12px',
    color: '#94A3B8',
    marginTop: '2px',
    whiteSpace: 'nowrap'
  },
  reservationsBadge: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    backgroundColor: '#FFF7ED',
    border: '1px solid #FFEDD5',
    color: '#EA580C',
    padding: '3px 10px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontSize: '12px',
    fontWeight: '700'
  },
  internalStaffText: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    fontSize: '12px',
    fontWeight: '600',
    color: '#64748B',
    backgroundColor: '#F8FAFC',
    border: '1px solid #E2E8F0',
    padding: '3px 10px',
    borderRadius: 'var(--radius-full, 9999px)'
  },
  roleBadge: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    padding: '4px 10px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontWeight: '800',
    fontSize: '11px'
  },
  roleSelectorWrapper: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    justifyContent: 'flex-end',
    flexWrap: 'nowrap'
  },
  pendingBadge: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    backgroundColor: '#FEF3C7',
    color: '#B45309',
    border: '1px solid #F59E0B',
    fontSize: '10px',
    padding: '2px 7px',
    borderRadius: '9999px',
    fontWeight: '800'
  },
  approveBtn: {
    padding: '6px 10px',
    borderRadius: '6px',
    border: '1.5px solid #16A34A',
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    fontSize: '12px',
    fontWeight: '800',
    whiteSpace: 'nowrap',
    flexShrink: 0
  },
  blacklistBtn: {
    padding: '6px 10px',
    borderRadius: '6px',
    border: '1.5px solid #FECACA',
    backgroundColor: '#FEF2F2',
    color: '#B91C1C',
    fontSize: '11px',
    fontWeight: '800',
    whiteSpace: 'nowrap',
    flexShrink: 0
  },
  unblacklistBtn: {
    padding: '6px 10px',
    borderRadius: '6px',
    border: '1.5px solid #86EFAC',
    backgroundColor: '#DCFCE7',
    color: '#15803D',
    fontSize: '11px',
    fontWeight: '800',
    whiteSpace: 'nowrap',
    flexShrink: 0
  },
  inlineRoleSelect: {
    width: '110px',
    flexShrink: 0,
    padding: '6px 8px',
    borderRadius: '6px',
    border: '1.5px solid #CBD5E1',
    backgroundColor: '#FFFDF9',
    fontSize: '12px',
    fontWeight: '700',
    color: '#334155',
    outline: 'none'
  },
  spinnerIcon: {
    fontSize: '12px'
  },
  selfProtectedText: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#64748B',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    whiteSpace: 'nowrap',
    padding: '5px 10px',
    backgroundColor: '#F8FAFC',
    borderRadius: '6px',
    border: '1px solid #E2E8F0'
  }
};

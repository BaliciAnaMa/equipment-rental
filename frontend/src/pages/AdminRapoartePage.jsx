import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminApi } from '../api/client';
import AdminNavigation from '../components/AdminNavigation';

export default function AdminRapoartePage({ utilizatorCurent }) {
  const navigate = useNavigate();

  const [dateStatistici, setDateStatistici] = useState(null);
  const [seIncarca, setSeIncarca] = useState(true);
  const [eroare, setEroare] = useState('');
  const [mesajJob, setMesajJob] = useState('');
  const [ruleazaJob, setRuleazaJob] = useState(false);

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

  // Încărcare rapoarte
  const incarcaRapoarte = async () => {
    try {
      setSeIncarca(true);
      setEroare('');
      const res = await adminApi.obtineRapoarte();
      setDateStatistici(res.statistici || null);
    } catch (err) {
      console.error('Eroare la încărcarea rapoartelor admin:', err);
      setEroare(err.message || 'Nu s-au putut genera rapoartele din baza de date.');
    } finally {
      setSeIncarca(false);
    }
  };

  useEffect(() => {
    if (utilizatorCurent && utilizatorCurent.rol === 'admin') {
      incarcaRapoarte();
    }
  }, [utilizatorCurent]);

  const handleRuleazaJobIntarzieri = async () => {
    try {
      setRuleazaJob(true);
      setMesajJob('');
      const res = await adminApi.ruleazaJobIntarzieri();
      setMesajJob(res.mesaj || 'Verificare întârzieri executată cu succes.');
      await incarcaRapoarte();
    } catch (err) {
      console.error('Eroare job întârzieri:', err);
      setEroare(err.message || 'Eroare la rularea jobului de întârzieri.');
    } finally {
      setRuleazaJob(false);
    }
  };

  const statistici = dateStatistici || {
    venit_chirii_confirmate: 0,
    garantii_active: 0,
    total_rezervari: 0,
    distributie_rezervari: {
      in_asteptare: 0,
      confirmata: 0,
      predata: 0,
      returnata: 0,
      anulata: 0
    },
    utilizatori: { total: 0, clienti: 0, operatori: 0, admini: 0 },
    inventar: { total_echipamente: 0, total_unitati_stoc: 0, total_unitati_disponibile: 0, valoare_estimata_inventar: 0 },
    top_echipamente: []
  };

  const distributie = statistici.distributie_rezervari || {};
  const totalRez = statistici.total_rezervari || 1;

  // Statusuri folosind strict paleta caldă RentCam
  const statusConfig = [
    { cheie: 'returnata', eticheta: 'Finalizate (Returnate)', icon: '🏁', culoare: '#16A34A', count: distributie.returnata || 0 },
    { cheie: 'predata', eticheta: 'În desfășurare (Predate)', icon: '🚀', culoare: '#EA580C', count: distributie.predata || 0 },
    { cheie: 'confirmata', eticheta: 'Confirmate (În pregătire)', icon: '✅', culoare: '#E11D48', count: distributie.confirmata || 0 },
    { cheie: 'in_asteptare', eticheta: 'În așteptare (Noi)', icon: '⏳', culoare: '#D97706', count: distributie.in_asteptare || 0 },
    { cheie: 'anulata', eticheta: 'Anulate / Respinse', icon: '❌', culoare: '#DC2626', count: distributie.anulata || 0 }
  ];

  return (
    <div style={styles.page}>
      {/* Sub-navigație caldă RentCam */}
      <AdminNavigation
        utilizatorCurent={utilizatorCurent}
        titlu="3. Rapoarte & Venituri Financiare"
        subtitlu="Monitorizarea fluxurilor de numerar, a garanțiilor reținute și a celor mai profitabile echipamente."
        onRefresh={incarcaRapoarte}
        seIncarca={seIncarca}
      />

      {/* Bară de instrumente / Buton discret Job Întârzieri */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
        {mesajJob && (
          <span style={{ fontSize: '13px', fontWeight: '600', color: '#15803D', backgroundColor: '#DCFCE7', padding: '6px 12px', borderRadius: '6px' }}>
            ✓ {mesajJob}
          </span>
        )}
        <button
          onClick={handleRuleazaJobIntarzieri}
          disabled={ruleazaJob}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 14px',
            backgroundColor: '#F8FAFC',
            border: '1.5px solid #CBD5E1',
            borderRadius: '8px',
            fontSize: '12px',
            fontWeight: '700',
            color: '#334155',
            cursor: ruleazaJob ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease'
          }}
          title="Execută manual jobul de calcul penalizări și trimitere notificări e-mail pentru întârzieri (pentru demo la laborator)"
        >
          <span>⏱️</span>
          <span>{ruleazaJob ? 'Se verifică întârzierile...' : 'Rulează verificare întârzieri'}</span>
        </button>
      </div>

      {eroare && (
        <div style={styles.errorBanner}>
          <span style={styles.bannerIcon}>⚠️</span>
          <span>{eroare}</span>
        </div>
      )}

      {/* 4 Carduri financiare principale KPI cu paleta caldă */}
      <div style={styles.kpiGrid}>
        {/* Venituri din Chirii - Coral / Roșu RentCam */}
        <div style={{ ...styles.kpiCard, borderTop: '4px solid #E11D48', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>VENIT TOTAL CHIRII</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF1F2', color: '#E11D48' }}>ÎNCASAT</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#E11D48' }}>
            {Number(statistici.venit_chirii_confirmate || 0).toLocaleString('ro-RO')}{' '}
            <span style={styles.kpiUnit}>RON</span>
          </div>
          <div style={styles.kpiFooter}>Comenzi confirmate, predate și returnate</div>
        </div>

        {/* Garanții Active Reținute - Portocaliu */}
        <div style={{ ...styles.kpiCard, borderTop: '4px solid #EA580C', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>GARANȚII ACTIVE ÎN CURS</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF7ED', color: '#EA580C' }}>CUSTODIE</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#EA580C' }}>
            {Number(statistici.garantii_active || 0).toLocaleString('ro-RO')}{' '}
            <span style={styles.kpiUnit}>RON</span>
          </div>
          <div style={styles.kpiFooter}>Reținute pentru rezervări în derulare</div>
        </div>

        {/* Total Rezervări - Chihlimbar Amber */}
        <div style={{ ...styles.kpiCard, borderTop: '4px solid #D97706', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>TOTAL REZERVĂRI</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFFBEB', color: '#D97706' }}>VOLUM</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#B45309' }}>
            {statistici.total_rezervari || 0}
          </div>
          <div style={styles.kpiFooter}>
            {(distributie.returnata || 0) + (distributie.predata || 0)} comenzi active/finalizate
          </div>
        </div>

        {/* Echipamente în Catalog - Verde */}
        <div style={{ ...styles.kpiCard, borderTop: '4px solid #16A34A', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>UNITĂȚI ÎN STOC</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#DCFCE7', color: '#16A34A' }}>CAPACITATE</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#16A34A' }}>
            {statistici.inventar?.total_unitati_stoc || 0}{' '}
            <span style={{ fontSize: '15px', color: '#64748B', fontWeight: '600' }}>
              ({statistici.inventar?.total_unitati_disponibile || 0} libere)
            </span>
          </div>
          <div style={styles.kpiFooter}>Distribuite pe {statistici.inventar?.total_echipamente || 0} modele</div>
        </div>
      </div>

      {/* Secțiuni Grid 2 Coloane: Distribuție Rezervări & Rezumat Utilizatori */}
      <div style={styles.twoColGrid}>
        {/* Distribuția rezervărilor pe statusuri */}
        <div style={styles.sectionCard}>
          <div style={styles.sectionHeader}>
            <div>
              <h3 style={styles.sectionTitle}>📊 Distribuția Rezervărilor pe Statusuri</h3>
              <p style={styles.sectionSubtitle}>Ponderea comenzilor înregistrate în sistemul RentCam.</p>
            </div>
            <span style={styles.sectionMeta}>{statistici.total_rezervari} comenzi</span>
          </div>

          <div style={styles.statusBarsContainer}>
            {statusConfig.map((item) => {
              const procent = Math.round((item.count / totalRez) * 100);
              return (
                <div key={item.cheie} style={styles.statusBarItem}>
                  <div style={styles.statusBarTop}>
                    <div style={styles.statusLabelRow}>
                      <span style={{ fontSize: '14px' }}>{item.icon}</span>
                      <span style={styles.statusName}>{item.eticheta}</span>
                    </div>
                    <div style={styles.statusCountRow}>
                      <strong style={{ color: '#0F172A' }}>{item.count}</strong>
                      <span style={styles.statusPercent}>({procent}%)</span>
                    </div>
                  </div>
                  <div style={styles.barTrack}>
                    <div
                      style={{
                        ...styles.barFill,
                        width: `${Math.max(procent, item.count > 0 ? 3 : 0)}%`,
                        backgroundColor: item.culoare
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rezumat Comunitate & Ecosistem RentCam */}
        <div style={styles.sectionCard}>
          <div style={styles.sectionHeader}>
            <div>
              <h3 style={styles.sectionTitle}>👥 Ecosistem & Conturi RentCam</h3>
              <p style={styles.sectionSubtitle}>Distribuția comunității de producție și operațiuni.</p>
            </div>
            <span style={styles.sectionMeta}>{statistici.utilizatori?.total || 0} utilizatori</span>
          </div>

          <div style={styles.ecosystemGrid}>
            <div style={styles.ecoBox}>
              <div style={styles.ecoIcon}>🎬</div>
              <div style={{ ...styles.ecoValue, color: '#EA580C' }}>{statistici.utilizatori?.clienti || 0}</div>
              <div style={styles.ecoLabel}>Clienți & Profesioniști Foto-Video</div>
              <div style={styles.ecoSub}>Pot rezerva echipamente online</div>
            </div>

            <div style={styles.ecoBox}>
              <div style={styles.ecoIcon}>📋</div>
              <div style={{ ...styles.ecoValue, color: '#D97706' }}>{statistici.utilizatori?.operatori || 0}</div>
              <div style={styles.ecoLabel}>Operatori Ghișeu</div>
              <div style={styles.ecoSub}>Predare, retur și stocuri</div>
            </div>

            <div style={styles.ecoBox}>
              <div style={styles.ecoIcon}>🛡️</div>
              <div style={{ ...styles.ecoValue, color: '#E11D48' }}>{statistici.utilizatori?.admini || 0}</div>
              <div style={styles.ecoLabel}>Administratori</div>
              <div style={styles.ecoSub}>Rapoarte și setări globale</div>
            </div>

            <div style={styles.ecoBox}>
              <div style={styles.ecoIcon}>📦</div>
              <div style={{ ...styles.ecoValue, color: '#0F172A' }}>{statistici.inventar?.total_echipamente || 0}</div>
              <div style={styles.ecoLabel}>Echipamente Unice</div>
              <div style={styles.ecoSub}>Camere, obiective, lumini, audio</div>
            </div>
          </div>
        </div>
      </div>

      {/* Top 6 Echipamente Închiriate — Tabel curat fără scrollbar */}
      <div style={{ ...styles.sectionCard, marginTop: '24px' }}>
        <div style={styles.sectionHeader}>
          <div>
            <h3 style={styles.sectionTitle}>🏆 Top Echipamente După Închirieri & Venit Generat</h3>
            <p style={styles.sectionSubtitle}>
              Cele mai solicitate echipamente din flotă și randamentul lor financiar calculat din comenzile validate.
            </p>
          </div>
          <span style={styles.badgeTop}>TOP 6 PERFORMANȚĂ</span>
        </div>

        {statistici.top_echipamente && statistici.top_echipamente.length > 0 ? (
          <div style={{ width: '100%', overflowX: 'hidden' }}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={{ ...styles.th, width: '40px', textAlign: 'center' }}>#</th>
                  <th style={{ ...styles.th, width: '50px', textAlign: 'center' }}>Foto</th>
                  <th style={styles.th}>Echipament & Cod</th>
                  <th style={styles.th}>Categorie & Brand</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Nr. Închirieri</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Unități Închiriate</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Tarif / Zi</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Venit Generat</th>
                </tr>
              </thead>
              <tbody>
                {statistici.top_echipamente.map((item, index) => {
                  return (
                    <tr key={item.id} style={styles.tr}>
                      <td style={{ ...styles.td, textAlign: 'center', fontWeight: '900', color: index === 0 ? '#E11D48' : '#64748B' }}>
                        #{index + 1}
                      </td>

                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <div style={styles.tableThumb}>
                          {item.imagine_url ? (
                            <img
                              src={item.imagine_url}
                              alt={item.nume}
                              style={styles.tableThumbImg}
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = 'https://placehold.co/40x40/f1f5f9/64748b?text=Cam';
                              }}
                            />
                          ) : (
                            <span>📷</span>
                          )}
                        </div>
                      </td>

                      <td style={styles.td}>
                        <div style={styles.itemTitle}>{item.nume}</div>
                        <span style={styles.itemCode}>{item.cod_echipament}</span>
                      </td>

                      <td style={styles.td}>
                        <span style={styles.categoryBadge}>{item.categorie}</span>
                        <div style={styles.itemBrand}>{item.marca}</div>
                      </td>

                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <span style={styles.inchirieriBadge}>
                          {item.numar_inchirieri} contracte
                        </span>
                      </td>

                      <td style={{ ...styles.td, textAlign: 'center', fontWeight: '800', color: '#0F172A' }}>
                        {item.unitati_inchiriate} buc.
                      </td>

                      <td style={{ ...styles.td, textAlign: 'right', color: '#64748B', fontWeight: '600' }}>
                        {Number(item.pret_1_zi || 0).toFixed(0)} RON
                      </td>

                      <td style={{ ...styles.td, textAlign: 'right', fontWeight: '900', color: '#E11D48', fontSize: '14px' }}>
                        {Number(item.venit_generat || 0).toLocaleString('ro-RO')} <span style={{ fontSize: '11px', color: '#94A3B8', fontWeight: '600' }}>RON</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={styles.emptyState}>Nu există încă date suficiente pentru topul echipamentelor.</div>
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
  kpiUnit: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#94A3B8'
  },
  kpiFooter: {
    fontSize: '11px',
    color: '#64748B',
    lineHeight: 1.3
  },
  twoColGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))',
    gap: '20px'
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 'var(--radius-xl, 16px)',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    padding: '24px',
    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))'
  },
  sectionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
    borderBottom: '1px solid #F1F5F9',
    paddingBottom: '14px'
  },
  sectionTitle: {
    fontSize: '16px',
    fontWeight: '900',
    color: '#0F172A',
    margin: 0
  },
  sectionSubtitle: {
    fontSize: '13px',
    color: '#64748B',
    margin: '4px 0 0'
  },
  sectionMeta: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#EA580C',
    backgroundColor: '#FFF7ED',
    border: '1px solid #FFEDD5',
    padding: '4px 10px',
    borderRadius: 'var(--radius-full, 9999px)'
  },
  badgeTop: {
    fontSize: '11px',
    fontWeight: '800',
    backgroundColor: '#FFF1F2',
    color: '#E11D48',
    border: '1px solid #FECDD3',
    padding: '4px 10px',
    borderRadius: 'var(--radius-full, 9999px)'
  },
  statusBarsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px'
  },
  statusBarItem: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  statusBarTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: '13px'
  },
  statusLabelRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  statusName: {
    fontWeight: '700',
    color: '#334155'
  },
  statusCountRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '13px'
  },
  statusPercent: {
    color: '#94A3B8',
    fontSize: '12px',
    fontWeight: '600'
  },
  barTrack: {
    width: '100%',
    height: '8px',
    backgroundColor: '#F1F5F9',
    borderRadius: '999px',
    overflow: 'hidden'
  },
  barFill: {
    height: '100%',
    borderRadius: '999px',
    transition: 'width 0.4s ease'
  },
  ecosystemGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '14px'
  },
  ecoBox: {
    backgroundColor: '#FFFDF9',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    borderRadius: 'var(--radius-lg, 12px)',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center'
  },
  ecoIcon: {
    fontSize: '24px',
    marginBottom: '6px'
  },
  ecoValue: {
    fontSize: '24px',
    fontWeight: '900',
    marginBottom: '2px'
  },
  ecoLabel: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#334155'
  },
  ecoSub: {
    fontSize: '11px',
    color: '#94A3B8',
    marginTop: '2px'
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
    padding: '12px 14px',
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
    padding: '12px 14px',
    verticalAlign: 'middle'
  },
  tableThumb: {
    width: '38px',
    height: '38px',
    borderRadius: '8px',
    backgroundColor: '#F8FAFC',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    border: '1px solid #E2E8F0',
    margin: '0 auto'
  },
  tableThumbImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  itemTitle: {
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: '2px'
  },
  itemCode: {
    fontFamily: 'monospace',
    fontSize: '11px',
    backgroundColor: '#F1F5F9',
    padding: '1px 6px',
    borderRadius: '4px',
    color: '#64748B',
    fontWeight: '700'
  },
  categoryBadge: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    backgroundColor: '#FFF7ED',
    color: '#C2410C',
    border: '1px solid #FFEDD5',
    padding: '3px 8px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontSize: '11px',
    fontWeight: '700'
  },
  itemBrand: {
    fontSize: '11px',
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: '2px'
  },
  inchirieriBadge: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    backgroundColor: '#FFF7ED',
    color: '#EA580C',
    border: '1px solid #FFEDD5',
    padding: '3px 8px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontSize: '12px',
    fontWeight: '800'
  },
  emptyState: {
    padding: '36px',
    textAlign: 'center',
    color: '#64748B',
    fontSize: '14px'
  }
};

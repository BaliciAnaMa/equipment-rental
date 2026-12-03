import { cereConfirmare, arataMesaj } from "../components/dialogHelper";
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { echipamenteApi, adminApi } from '../api/client';
import AdminNavigation from '../components/AdminNavigation';

export default function AdminCatalogPage({ utilizatorCurent }) {
  const navigate = useNavigate();

  const [echipamente, setEchipamente] = useState([]);
  const [categorii, setCategorii] = useState([]);
  const [seIncarca, setSeIncarca] = useState(true);
  const [eroare, setEroare] = useState('');
  const [mesajSucces, setMesajSucces] = useState('');

  // Filtrare și căutare
  const [filtruCategorie, setFiltruCategorie] = useState('Toate');
  const [termenCautare, setTermenCautare] = useState('');

  // Modal Echipament (Adăugare / Editare)
  const [modalEchipamentDeschis, setModalEchipamentDeschis] = useState(false);
  const [echipamentEditat, setEchipamentEditat] = useState(null);
  const [formEchipament, setFormEchipament] = useState({
    nume: '',
    cod_produs: '',
    brand: '',
    categorie: '',
    descriere: '',
    pret_pe_zi: '',
    garantie: '',
    stoc_total: '1',
    stoc_disponibil: '1',
    status: 'disponibil',
    imagine_url: ''
  });
  const [seSalveazaEchipament, setSeSalveazaEchipament] = useState(false);
  const [seIncarcaImagineS3, setSeIncarcaImagineS3] = useState(false);
  const [eroareUploadS3, setEroareUploadS3] = useState('');

  // Modal Categorie Nouă
  const [modalCategorieDeschis, setModalCategorieDeschis] = useState(false);
  const [formCategorie, setFormCategorie] = useState({ nume: '', slug: '', descriere: '' });
  const [seSalveazaCategorie, setSeSalveazaCategorie] = useState(false);

  // Verificare acces admin
  useEffect(() => {
    if (!utilizatorCurent) {
      navigate('/login');
      return;
    }
    if (utilizatorCurent.rol !== 'admin') {
      navigate('/');
    }
  }, [utilizatorCurent, navigate]);

  // Încărcare date catalog
  const incarcaDate = async () => {
    try {
      setSeIncarca(true);
      setEroare('');
      const [resEchipamente, resCategorii] = await Promise.all([
        echipamenteApi.listeaza(),
        echipamenteApi.categorii()
      ]);
      setEchipamente(resEchipamente.echipamente || []);
      setCategorii(resCategorii.categorii || []);
    } catch (err) {
      console.error('Eroare la încărcarea catalogului admin:', err);
      setEroare(err.message || 'Nu s-au putut încărca datele din baza de date.');
    } finally {
      setSeIncarca(false);
    }
  };

  useEffect(() => {
    if (utilizatorCurent && utilizatorCurent.rol === 'admin') {
      incarcaDate();
    }
  }, [utilizatorCurent]);

  // Deschidere modal adăugare
  const handleDeschideAdaugare = () => {
    setEchipamentEditat(null);
    setFormEchipament({
      nume: '',
      cod_produs: '',
      brand: '',
      categorie: categorii[0] || 'Video Cinema',
      descriere: '',
      pret_pe_zi: '',
      garantie: '',
      stoc_total: '1',
      stoc_disponibil: '1',
      status: 'disponibil',
      imagine_url: ''
    });
    setModalEchipamentDeschis(true);
  };

  // Deschidere modal editare
  const handleDeschideEditare = (item) => {
    setEchipamentEditat(item);
    setFormEchipament({
      nume: item.nume || '',
      cod_produs: item.cod_echipament || item.cod_produs || '',
      brand: item.marca || item.brand || '',
      categorie: item.categorie || '',
      descriere: item.descriere || '',
      pret_pe_zi: item.pret_1_zi !== undefined ? item.pret_1_zi : (item.pret_pe_zi || ''),
      garantie: item.garantie !== undefined ? item.garantie : '',
      stoc_total: item.stoc_total !== undefined ? item.stoc_total : '1',
      stoc_disponibil: item.stoc_disponibil !== undefined ? item.stoc_disponibil : '1',
      status: item.status || 'disponibil',
      imagine_url: item.imagine_url || ''
    });
    setModalEchipamentDeschis(true);
  };

  // Handler pentru upload imagine în Object Storage S3
  const handleUploadImagineS3 = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    setEroareUploadS3('');

    // Validare client-side tip imagine
    const tipuriAcceptate = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!tipuriAcceptate.includes(file.type)) {
      setEroareUploadS3('Sunt permise doar fișiere imagine reale (JPEG, PNG, WebP, AVIF).');
      return;
    }

    // Validare client-side max 5 MB
    const MAX_MB = 5;
    if (file.size > MAX_MB * 1024 * 1024) {
      setEroareUploadS3(`Fișierul depășește limita maximă de ${MAX_MB} MB.`);
      return;
    }

    try {
      setSeIncarcaImagineS3(true);
      const res = await adminApi.incarcaImagine(file, 'echipamente');
      if (res && res.url) {
        setFormEchipament((prev) => ({
          ...prev,
          imagine_url: res.url
        }));
      }
    } catch (err) {
      console.error('Eroare la upload imagine în S3:', err);
      setEroareUploadS3(err.message || 'Nu s-a putut încărca imaginea în S3.');
    } finally {
      setSeIncarcaImagineS3(false);
      // Reset input value pentru a permite reselectarea aceluiași fișier
      e.target.value = '';
    }
  };

  // Salvare echipament
  const handleSalveazaEchipament = async (e) => {
    e.preventDefault();
    try {
      setSeSalveazaEchipament(true);
      setEroare('');

      const payload = {
        nume: formEchipament.nume.trim(),
        cod_produs: formEchipament.cod_produs.trim(),
        brand: formEchipament.brand.trim(),
        categorie: formEchipament.categorie.trim(),
        descriere: formEchipament.descriere.trim(),
        pret_pe_zi: Number(formEchipament.pret_pe_zi),
        garantie: Number(formEchipament.garantie),
        stoc_total: Number(formEchipament.stoc_total),
        stoc_disponibil: Number(formEchipament.stoc_disponibil),
        status: formEchipament.status,
        imagine_url: formEchipament.imagine_url.trim() || null
      };

      if (!payload.nume || !payload.cod_produs || !payload.brand || !payload.categorie) {
        setEroare('Te rugăm să completezi toate câmpurile obligatorii: Nume, Cod, Brand, Categorie.');
        setSeSalveazaEchipament(false);
        return;
      }

      if (echipamentEditat) {
        await adminApi.actualizeazaEchipament(echipamentEditat.id, payload);
        setMesajSucces(`Echipamentul „${payload.nume}” a fost actualizat cu succes.`);
      } else {
        await adminApi.creeazaEchipament(payload);
        setMesajSucces(`Echipamentul „${payload.nume}” a fost adăugat în catalog.`);
      }

      setModalEchipamentDeschis(false);
      await incarcaDate();
      setTimeout(() => setMesajSucces(''), 4500);
    } catch (err) {
      console.error('Eroare la salvarea echipamentului:', err);
      setEroare(err.message || 'A apărut o eroare la salvarea echipamentului.');
    } finally {
      setSeSalveazaEchipament(false);
    }
  };

  // Schimbare imediată status operațional (disponibil / mentenanta / indisponibil)
  const handleSchimbaStatusSelect = async (item, statusNou) => {
    if (!statusNou || item.status === statusNou) return;
    if (statusNou === 'disponibil' && Number(item.stoc_disponibil) <= 0) {
      await arataMesaj(
        `Echipamentul „${item.nume}” este Epuizat (0 unități disponibile). Nu poate fi setat ca „disponibil” cât timp stocul disponibil este 0.`,
        'Echipament epuizat'
      );
      return;
    }
    try {
      setEroare('');
      const res = await adminApi.schimbaStatusEchipament(item.id, statusNou);
      setMesajSucces(res.mesaj || `Statusul echipamentului a fost actualizat la „${statusNou}”.`);
      await incarcaDate();
      setTimeout(() => setMesajSucces(''), 3500);
    } catch (err) {
      setEroare(err.message || 'Eroare la actualizarea statusului.');
    }
  };

  // Toggle rapid Activare / Dezactivare
  const handleSchimbaStatusRapid = async (item) => {
    const statusNou = item.status === 'disponibil' ? 'indisponibil' : 'disponibil';
    if (statusNou === 'disponibil' && Number(item.stoc_disponibil) <= 0) {
      await arataMesaj(
        `Echipamentul „${item.nume}” este Epuizat (0 unități disponibile). Nu poate fi activat ca „disponibil” cât timp stocul disponibil este 0.`,
        'Echipament epuizat'
      );
      return;
    }
    const actiune = statusNou === 'disponibil' ? 'activezi' : 'dezactivezi';

    if (!await cereConfirmare({ title: "Confirmare acțiune", message: `Ești sigur că vrei să ${actiune} echipamentul „${item.nume}”?`, variant: "danger", confirmLabel: "Da, continuă" })) {
      return;
    }

    try {
      setEroare('');
      const res = await adminApi.schimbaStatusEchipament(item.id, statusNou);
      setMesajSucces(res.mesaj || `Statusul echipamentului a fost actualizat la „${statusNou}”.`);
      await incarcaDate();
      setTimeout(() => setMesajSucces(''), 3500);
    } catch (err) {
      setEroare(err.message || 'Eroare la actualizarea statusului.');
    }
  };

  // Ștergere echipament
  const handleStergeEchipament = async (item) => {
    if (!(await cereConfirmare({ title: "Confirmare ștergere", message: `Atenție! Ștergi echipamentul „${item.nume}” (${item.cod_echipament})?\nDacă există în rezervări anterioare, va fi marcat automat ca 'indisponibil' (soft-delete).`, variant: "danger", confirmLabel: "Șterge echipamentul" }))) {
      return;
    }
    try {
      const res = await adminApi.stergeEchipament(item.id);
      setMesajSucces(res.mesaj || 'Echipamentul a fost procesat.');
      await incarcaDate();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      setEroare(err.message || 'Eroare la ștergerea echipamentului.');
    }
  };

  // Creare Categorie Nouă
  const handleSalveazaCategorie = async (e) => {
    e.preventDefault();
    if (!formCategorie.nume.trim()) {
      setEroare('Numele categoriei este obligatoriu.');
      return;
    }

    try {
      setSeSalveazaCategorie(true);
      await adminApi.creeazaCategorie(formCategorie);
      setMesajSucces(`Categoria „${formCategorie.nume}” a fost creată cu succes.`);
      setModalCategorieDeschis(false);
      setFormCategorie({ nume: '', slug: '', descriere: '' });
      await incarcaDate();
      setTimeout(() => setMesajSucces(''), 4000);
    } catch (err) {
      setEroare(err.message || 'Eroare la crearea categoriei.');
    } finally {
      setSeSalveazaCategorie(false);
    }
  };

  // KPI-uri
  const totalEchipamente = echipamente.length;
  const echipamenteActive = echipamente.filter((e) => e.status === 'disponibil').length;
  const totalCategorii = categorii.length;
  const valoareTotalaInventar = echipamente.reduce(
    (acc, curr) => acc + (Number(curr.stoc_total || 0) * Number(curr.pret_1_zi || 0)),
    0
  );

  // Filtrare tabel
  const echipamenteFiltrate = echipamente.filter((item) => {
    const q = termenCautare.toLowerCase().trim();
    const potrivesteCategorie = filtruCategorie === 'Toate' || item.categorie === filtruCategorie;
    const potrivesteCautare =
      !q ||
      item.nume?.toLowerCase().includes(q) ||
      item.cod_echipament?.toLowerCase().includes(q) ||
      item.marca?.toLowerCase().includes(q) ||
      item.categorie?.toLowerCase().includes(q);

    return potrivesteCategorie && potrivesteCautare;
  });

  return (
    <div style={styles.page}>
      {/* Sub-navigație caldă RentCam */}
      <AdminNavigation
        utilizatorCurent={utilizatorCurent}
        titlu="1. Catalog Echipamente & Inventar"
        subtitlu="Controlul complet al echipamentelor închiriabile, tarifelor pe zi, garanțiilor și stocurilor fizice."
        onRefresh={incarcaDate}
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

      {/* 4 Carduri KPI sus */}
      <div style={styles.kpiGrid}>
        <div style={{ ...styles.kpiCard, borderColor: '#FED7AA', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>TOTAL ECHIPAMENTE</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF7ED', color: '#EA580C' }}>CATALOG</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#0F172A' }}>{totalEchipamente}</div>
          <div style={styles.kpiFooter}>Modele distincte în baza de date</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#BBF7D0', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>ECHIPAMENTE ACTIVE</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#DCFCE7', color: '#16A34A' }}>DISPONIBIL</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#16A34A' }}>{echipamenteActive}</div>
          <div style={styles.kpiFooter}>Vizibile și închiriabile pe site</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#FECDD3', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>CATEGORII</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FFF1F2', color: '#E11D48' }}>STRUCTURĂ</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#E11D48' }}>{totalCategorii}</div>
          <div style={styles.kpiFooter}>Secțiuni de clasificare catalog</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#FDE68A', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>VALOARE ESTIMATĂ ZI</span>
            <span style={{ ...styles.kpiBadge, backgroundColor: '#FEF3C7', color: '#D97706' }}>CAPACITATE</span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#B45309' }}>
            {valoareTotalaInventar.toLocaleString('ro-RO')} <span style={styles.currencySmall}>RON</span>
          </div>
          <div style={styles.kpiFooter}>Venit maxim teoretic / zi</div>
        </div>
      </div>

      {/* Bara de filtrare & acțiuni — REPARATĂ: bara de căutare nu mai este turtită */}
      <div style={styles.filterCard}>
        <div style={styles.filterRow}>
          {/* Container căutare larg și flexibil */}
          <div style={styles.searchWrapper}>
            <span style={styles.searchIcon}>🔍</span>
            <input
              type="text"
              placeholder="Caută echipament după nume, cod sau brand..."
              value={termenCautare}
              onChange={(e) => setTermenCautare(e.target.value)}
              style={styles.searchInput}
            />
            {termenCautare && (
              <button onClick={() => setTermenCautare('')} style={styles.clearSearchBtn} title="Șterge căutarea">✕</button>
            )}
          </div>

          {/* Selector categorii */}
          <select
            value={filtruCategorie}
            onChange={(e) => setFiltruCategorie(e.target.value)}
            style={styles.categorySelect}
          >
            <option value="Toate">Toate Categoriile ({echipamente.length})</option>
            {categorii.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* Butoane primare & secundare cu paleta RentCam */}
          <div style={styles.actionsGroup}>
            <button onClick={() => setModalCategorieDeschis(true)} style={styles.btnCategory}>
              <span>+ Categorie Nouă</span>
            </button>
            <button onClick={handleDeschideAdaugare} style={styles.btnAddProduct}>
              <span>+ Adaugă Echipament</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tabel echipamente — FĂRĂ scrollbar orizontal, categorie whitespace-nowrap */}
      <div style={styles.tableCard}>
        {seIncarca && echipamente.length === 0 ? (
          <div style={styles.emptyState}>Se încarcă catalogul de echipamente...</div>
        ) : echipamenteFiltrate.length === 0 ? (
          <div style={styles.emptyState}>
            Nu s-au găsit echipamente conform filtrelor selectate.
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'hidden' }}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={{ ...styles.th, width: '48px', textAlign: 'center' }}>Foto</th>
                  <th style={styles.th}>Produs & Model</th>
                  <th style={styles.th}>Categorie</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Preț / Zi</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Garanție</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Stoc (Disp/Tot)</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Status</th>
                  <th style={{ ...styles.th, textAlign: 'right', width: '190px' }}>Acțiuni</th>
                </tr>
              </thead>
              <tbody>
                {echipamenteFiltrate.map((item) => {
                  const esteEpuizat = Number(item.stoc_disponibil) <= 0;
                  const esteDisponibil = item.status === 'disponibil' && !esteEpuizat;
                  const esteMentenanta = item.status === 'mentenanta';

                  return (
                    <tr key={item.id} style={styles.tr}>
                      {/* Thumbnail imagine */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <div style={styles.thumbnailBox}>
                          {item.imagine_url ? (
                            <img
                              src={item.imagine_url}
                              alt={item.nume}
                              style={styles.thumbnailImg}
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.style.display = 'none';
                                if (e.target.parentNode) {
                                  e.target.parentNode.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3" ry="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';
                                }
                              }}
                            />
                          ) : (
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2">
                              <rect x="3" y="3" width="18" height="18" rx="3" ry="3"></rect>
                              <circle cx="8.5" cy="8.5" r="1.5"></circle>
                              <polyline points="21 15 16 10 5 21"></polyline>
                            </svg>
                          )}
                        </div>
                      </td>

                      {/* Denumire & Cod */}
                      <td style={styles.td}>
                        <div style={styles.prodName}>{item.nume}</div>
                        <div style={styles.prodMeta}>
                          <span style={styles.prodCode}>{item.cod_echipament}</span>
                          <span style={styles.metaDot}>•</span>
                          <span style={styles.prodBrand}>{item.marca}</span>
                        </div>
                      </td>

                      {/* Categorie cu whitespace-nowrap conform cerinței */}
                      <td style={styles.td}>
                        <span style={styles.categoryBadge}>{item.categorie}</span>
                      </td>

                      {/* Preț / Zi */}
                      <td style={{ ...styles.td, textAlign: 'right', fontWeight: '800', color: '#0F172A' }}>
                        {Number(item.pret_1_zi || 0).toFixed(0)} <span style={styles.currency}>RON</span>
                      </td>

                      {/* Garanție */}
                      <td style={{ ...styles.td, textAlign: 'right', color: '#64748B', fontWeight: '600' }}>
                        {Number(item.garantie || 0).toFixed(0)} <span style={styles.currency}>RON</span>
                      </td>

                      {/* Stoc Disp / Total */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <span style={{
                          ...styles.stocBadge,
                          backgroundColor: item.stoc_disponibil > 0 ? '#ECFDF5' : '#FEF2F2',
                          color: item.stoc_disponibil > 0 ? '#059669' : '#DC2626',
                          borderColor: item.stoc_disponibil > 0 ? '#A7F3D0' : '#FECACA'
                        }}>
                          {item.stoc_disponibil} / {item.stoc_total}
                        </span>
                      </td>

                      {/* Status */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                          {esteEpuizat && (
                            <span
                              style={{
                                ...styles.statusBadge,
                                backgroundColor: '#FFF7ED',
                                color: '#C2410C',
                                borderColor: '#FDBA74',
                                fontWeight: '800'
                              }}
                              title="0 unități disponibile în stoc"
                            >
                              Epuizat
                            </span>
                          )}
                          <select
                            value={item.status || 'disponibil'}
                            onChange={(e) => handleSchimbaStatusSelect(item, e.target.value)}
                            style={{
                              ...styles.statusBadge,
                              cursor: 'pointer',
                              outline: 'none',
                              backgroundColor: esteDisponibil ? '#DCFCE7' : (esteMentenanta ? '#FEF3C7' : '#FEE2E2'),
                              color: esteDisponibil ? '#15803D' : (esteMentenanta ? '#B45309' : '#B91C1C'),
                              borderColor: esteDisponibil ? '#86EFAC' : (esteMentenanta ? '#FDE68A' : '#FECACA')
                            }}
                            title="Schimbă statusul operațional"
                          >
                            <option value="disponibil">disponibil</option>
                            <option value="mentenanta">mentenanta</option>
                            <option value="indisponibil">indisponibil</option>
                          </select>
                        </div>
                      </td>

                      {/* Butoane Acțiuni */}
                      <td style={{ ...styles.td, textAlign: 'right' }}>
                        <div style={styles.rowActions}>
                          <button
                            onClick={() => handleDeschideEditare(item)}
                            style={styles.actionBtnEdit}
                            title="Modifică echipamentul"
                          >
                            Editează
                          </button>

                          <button
                            onClick={() => handleSchimbaStatusRapid(item)}
                            style={{
                              ...styles.actionBtnStatus,
                              backgroundColor: esteDisponibil ? '#FFF1F2' : '#F0FDF4',
                              color: esteDisponibil ? '#E11D48' : '#16A34A',
                              borderColor: esteDisponibil ? '#FECDD3' : '#BBF7D0'
                            }}
                            title={esteDisponibil ? 'Dezactivează din catalog' : 'Activează echipamentul'}
                          >
                            {esteDisponibil ? 'Dezactiv.' : 'Activ.'}
                          </button>

                          <button
                            onClick={() => handleStergeEchipament(item)}
                            style={styles.actionBtnDelete}
                            title="Șterge echipamentul din catalog"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL ADĂUGARE / EDITARE ECHIPAMENT */}
      {modalEchipamentDeschis && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.modalTitle}>
                  {echipamentEditat ? 'Editează Echipament' : 'Adaugă Echipament Nou în Catalog'}
                </h2>
                <p style={styles.modalSubtitle}>
                  {echipamentEditat ? `Actualizare detalii pentru: ${echipamentEditat.cod_echipament}` : 'Completează specificațiile și stocurile inițiale.'}
                </p>
              </div>
              <button onClick={() => setModalEchipamentDeschis(false)} style={styles.closeBtn}>✕</button>
            </div>

            <form onSubmit={handleSalveazaEchipament} style={styles.modalForm}>
              <div style={styles.formGrid}>
                {/* Nume Echipament */}
                <div style={{ ...styles.formGroup, gridColumn: 'span 2' }}>
                  <label style={styles.label}>Nume Echipament *</label>
                  <input
                    type="text"
                    required
                    value={formEchipament.nume}
                    onChange={(e) => setFormEchipament({ ...formEchipament, nume: e.target.value })}
                    placeholder="ex: Sony FX3 Cinema Line Full-Frame"
                    style={styles.input}
                  />
                </div>

                {/* Cod Produs */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Cod Produs (Unic) *</label>
                  <input
                    type="text"
                    required
                    value={formEchipament.cod_produs}
                    onChange={(e) => setFormEchipament({ ...formEchipament, cod_produs: e.target.value })}
                    placeholder="ex: eq_fx3_cinema"
                    style={styles.input}
                  />
                </div>

                {/* Brand */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Brand / Marcă *</label>
                  <input
                    type="text"
                    required
                    value={formEchipament.brand}
                    onChange={(e) => setFormEchipament({ ...formEchipament, brand: e.target.value })}
                    placeholder="ex: Sony, Canon, Blackmagic, Aputure"
                    style={styles.input}
                  />
                </div>

                {/* Categorie */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Categorie *</label>
                  <select
                    value={formEchipament.categorie}
                    onChange={(e) => setFormEchipament({ ...formEchipament, categorie: e.target.value })}
                    style={styles.input}
                  >
                    {categorii.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    {!categorii.includes(formEchipament.categorie) && formEchipament.categorie && (
                      <option value={formEchipament.categorie}>{formEchipament.categorie}</option>
                    )}
                  </select>
                </div>

                {/* Status */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Status Operațional</label>
                  <select
                    value={formEchipament.status}
                    onChange={(e) => {
                      const statusNou = e.target.value;
                      setFormEchipament((prev) => ({
                        ...prev,
                        status: statusNou,
                        stoc_disponibil:
                          statusNou !== 'disponibil'
                            ? '0'
                            : (Number(prev.stoc_disponibil) === 0 ? String(prev.stoc_total || '1') : prev.stoc_disponibil)
                      }));
                    }}
                    style={styles.input}
                  >
                    <option value="disponibil">Disponibil (Închiriabil)</option>
                    <option value="mentenanta">Mentenanță (Revizie tehnică)</option>
                    <option value="indisponibil">Indisponibil (Retras temporar)</option>
                  </select>
                </div>

                {/* Preț / Zi */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Preț Chirie / Zi (RON) *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={formEchipament.pret_pe_zi}
                    onChange={(e) => setFormEchipament({ ...formEchipament, pret_pe_zi: e.target.value })}
                    placeholder="ex: 350"
                    style={styles.input}
                  />
                </div>

                {/* Garanție */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Garanție Blocată (RON) *</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={formEchipament.garantie}
                    onChange={(e) => setFormEchipament({ ...formEchipament, garantie: e.target.value })}
                    placeholder="ex: 2500"
                    style={styles.input}
                  />
                </div>

                {/* Stoc Total */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Stoc Total (Unități) *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={formEchipament.stoc_total}
                    onChange={(e) => {
                      const totalVal = e.target.value;
                      setFormEchipament({
                        ...formEchipament,
                        stoc_total: totalVal,
                        stoc_disponibil: Math.min(Number(formEchipament.stoc_disponibil || 0), Number(totalVal) || 1).toString()
                      });
                    }}
                    style={styles.input}
                  />
                </div>

                {/* Stoc Disponibil */}
                <div style={styles.formGroup}>
                  <label style={styles.label}>Stoc Disponibil În Prezent</label>
                  <input
                    type="number"
                    min="0"
                    max={formEchipament.stoc_total || 100}
                    step="1"
                    value={formEchipament.stoc_disponibil}
                    onChange={(e) => setFormEchipament({ ...formEchipament, stoc_disponibil: e.target.value })}
                    style={styles.input}
                  />
                </div>

                {/* URL Imagine & Upload S3 */}
                <div style={{ ...styles.formGroup, gridColumn: 'span 2' }}>
                  <label style={styles.label}>
                    Fotografie Echipament (Object Storage S3)
                    <span style={styles.tipText}>Salvare automată în S3 cu thumbnail WebP optimizat</span>
                  </label>

                  {/* Zonă dedicată de Upload S3 */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    background: '#F8FAFC',
                    border: '1.5px dashed #CBD5E1',
                    borderRadius: 'var(--radius-md, 8px)',
                    marginBottom: '10px'
                  }}>
                    <input
                      type="file"
                      id="upload-s3-input"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleUploadImagineS3}
                      disabled={seIncarcaImagineS3}
                      style={{ display: 'none' }}
                    />
                    <label
                      htmlFor="upload-s3-input"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 16px',
                        background: seIncarcaImagineS3 ? '#94A3B8' : '#0F172A',
                        color: '#FFFFFF',
                        borderRadius: 'var(--radius-md, 6px)',
                        fontSize: '13px',
                        fontWeight: '700',
                        cursor: seIncarcaImagineS3 ? 'not-allowed' : 'pointer',
                        transition: 'background 0.2s'
                      }}
                    >
                      {seIncarcaImagineS3 ? '⏳ Se încarcă în S3...' : '📁 Încarcă fișier foto (max 5 MB)'}
                    </label>
                    <span style={{ fontSize: '12px', color: '#64748B' }}>
                      {seIncarcaImagineS3
                        ? 'Se generează thumbnail WebP și se urcă în MinIO/S3...'
                        : 'Formate acceptate: JPEG, PNG, WebP, AVIF'}
                    </span>
                  </div>

                  {eroareUploadS3 && (
                    <div style={{ color: '#DC2626', fontSize: '12px', fontWeight: '600', marginBottom: '8px' }}>
                      ⚠️ {eroareUploadS3}
                    </div>
                  )}

                  <input
                    type="text"
                    value={formEchipament.imagine_url}
                    onChange={(e) => setFormEchipament({ ...formEchipament, imagine_url: e.target.value })}
                    placeholder="/rentcam-media/echipamente/... sau URL extern"
                    style={styles.input}
                  />

                  {formEchipament.imagine_url && (
                    <div style={styles.imagePreviewRow}>
                      <span style={{ fontSize: '12px', color: '#64748B', fontWeight: '600' }}>Previzualizare S3:</span>
                      <img
                        src={formEchipament.imagine_url}
                        alt="Preview echipament"
                        style={styles.imagePreview}
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Descriere */}
                <div style={{ ...styles.formGroup, gridColumn: 'span 2' }}>
                  <label style={styles.label}>Descriere & Detalii Tehnice</label>
                  <textarea
                    rows="3"
                    value={formEchipament.descriere}
                    onChange={(e) => setFormEchipament({ ...formEchipament, descriere: e.target.value })}
                    placeholder="Senzor full-frame, 4K 120p, intrări audio XLR, accesorii incluse..."
                    style={styles.textarea}
                  />
                </div>
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setModalEchipamentDeschis(false)}
                  style={styles.btnSecondary}
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={seSalveazaEchipament}
                  style={styles.btnAddProduct}
                >
                  {seSalveazaEchipament ? 'Se salvează...' : (echipamentEditat ? 'Actualizează Echipament' : 'Salvează în Catalog')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CREARE CATEGORIE NOUĂ */}
      {modalCategorieDeschis && (
        <div style={styles.modalOverlay}>
          <div style={{ ...styles.modalContent, maxWidth: '500px' }}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.modalTitle}>+ Adaugă Categorie Nouă</h2>
                <p style={styles.modalSubtitle}>Organizează echipamentele în secțiuni dedicate.</p>
              </div>
              <button onClick={() => setModalCategorieDeschis(false)} style={styles.closeBtn}>✕</button>
            </div>

            <form onSubmit={handleSalveazaCategorie} style={styles.modalForm}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Denumire Categorie *</label>
                  <input
                    type="text"
                    required
                    value={formCategorie.nume}
                    onChange={(e) => setFormCategorie({ ...formCategorie, nume: e.target.value })}
                    placeholder="ex: Lumini & Grip, Drone & Gimbal..."
                    style={styles.input}
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Slug (Opțional - autogenerat)</label>
                  <input
                    type="text"
                    value={formCategorie.slug}
                    onChange={(e) => setFormCategorie({ ...formCategorie, slug: e.target.value })}
                    placeholder="ex: lumini-grip"
                    style={styles.input}
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Descriere Categorie</label>
                  <textarea
                    rows="2"
                    value={formCategorie.descriere}
                    onChange={(e) => setFormCategorie({ ...formCategorie, descriere: e.target.value })}
                    placeholder="Echipamente profesionale pentru iluminat și susținere..."
                    style={styles.textarea}
                  />
                </div>
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  onClick={() => setModalCategorieDeschis(false)}
                  style={styles.btnSecondary}
                >
                  Anulează
                </button>
                <button
                  type="submit"
                  disabled={seSalveazaCategorie}
                  style={styles.btnAddProduct}
                >
                  {seSalveazaCategorie ? 'Se creează...' : 'Creează Categorie'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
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
  currencySmall: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#94A3B8'
  },
  kpiFooter: {
    fontSize: '11px',
    color: '#64748B',
    lineHeight: 1.3
  },
  // Card Filtrare reparat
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
    flex: '1 1 280px',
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
  categorySelect: {
    padding: '10px 16px',
    borderRadius: 'var(--radius-md, 8px)',
    border: '1.5px solid var(--color-border, #CBD5E1)',
    fontSize: '13px',
    backgroundColor: '#FFFDF9',
    fontWeight: '700',
    color: '#334155',
    outline: 'none'
  },
  actionsGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginLeft: 'auto'
  },
  btnCategory: {
    backgroundColor: '#FFF7ED',
    color: '#EA580C',
    border: '1.5px solid #FDBA74',
    padding: '9px 16px',
    borderRadius: 'var(--radius-md, 8px)',
    fontSize: '13px',
    fontWeight: '800',
    cursor: 'pointer'
  },
  btnAddProduct: {
    backgroundColor: '#E11D48',
    color: '#FFFFFF',
    border: 'none',
    padding: '10px 18px',
    borderRadius: 'var(--radius-md, 8px)',
    fontSize: '13px',
    fontWeight: '800',
    cursor: 'pointer',
    boxShadow: '0 2px 6px rgba(225, 29, 72, 0.25)',
    transition: 'background-color 0.15s ease'
  },
  btnSecondary: {
    backgroundColor: '#FFFFFF',
    color: '#334155',
    border: '1.5px solid #CBD5E1',
    padding: '9px 16px',
    borderRadius: 'var(--radius-md, 8px)',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer'
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    border: '1.5px solid var(--color-border, #E2E8F0)',
    borderRadius: 'var(--radius-xl, 16px)',
    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.05))',
    overflow: 'hidden'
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
    padding: '14px 16px',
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
    padding: '12px 16px',
    verticalAlign: 'middle'
  },
  thumbnailBox: {
    width: '40px',
    height: '40px',
    borderRadius: '8px',
    backgroundColor: '#F8FAFC',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    border: '1px solid #E2E8F0',
    margin: '0 auto'
  },
  thumbnailImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  prodName: {
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: '2px'
  },
  prodMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '11px',
    color: '#64748B'
  },
  prodCode: {
    fontFamily: 'monospace',
    backgroundColor: '#F1F5F9',
    padding: '1px 6px',
    borderRadius: '4px',
    fontWeight: '700'
  },
  metaDot: {
    color: '#CBD5E1'
  },
  prodBrand: {
    fontWeight: '700',
    color: '#475569'
  },
  // whitespace-nowrap conform cerinței
  categoryBadge: {
    display: 'inline-block',
    whiteSpace: 'nowrap',
    backgroundColor: '#FFF7ED',
    color: '#C2410C',
    border: '1px solid #FFEDD5',
    padding: '4px 10px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontSize: '12px',
    fontWeight: '700'
  },
  currency: {
    fontSize: '11px',
    color: '#94A3B8',
    fontWeight: '600'
  },
  stocBadge: {
    display: 'inline-block',
    padding: '3px 8px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontWeight: '800',
    fontSize: '12px',
    border: '1px solid transparent'
  },
  statusBadge: {
    display: 'inline-block',
    padding: '3px 8px',
    borderRadius: 'var(--radius-full, 9999px)',
    fontWeight: '800',
    fontSize: '11px',
    textTransform: 'capitalize',
    border: '1px solid transparent'
  },
  rowActions: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '6px'
  },
  actionBtnEdit: {
    backgroundColor: '#FFF1F2',
    color: '#E11D48',
    border: '1px solid #FECDD3',
    padding: '5px 10px',
    borderRadius: 'var(--radius-sm, 6px)',
    fontSize: '12px',
    fontWeight: '800',
    cursor: 'pointer'
  },
  actionBtnStatus: {
    border: '1px solid transparent',
    padding: '5px 10px',
    borderRadius: 'var(--radius-sm, 6px)',
    fontSize: '12px',
    fontWeight: '800',
    cursor: 'pointer'
  },
  actionBtnDelete: {
    backgroundColor: '#F8FAFC',
    border: '1px solid #E2E8F0',
    padding: '5px 8px',
    borderRadius: 'var(--radius-sm, 6px)',
    cursor: 'pointer'
  },
  // Stiluri Modale
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    padding: '20px'
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 'var(--radius-xl, 16px)',
    width: '100%',
    maxWidth: '720px',
    maxHeight: '90vh',
    overflowY: 'auto',
    padding: '28px',
    boxShadow: 'var(--shadow-float, 0 20px 25px -5px rgba(0, 0, 0, 0.2))'
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #F1F5F9',
    paddingBottom: '16px',
    marginBottom: '20px'
  },
  modalTitle: {
    fontSize: '18px',
    fontWeight: '900',
    color: '#0F172A',
    margin: 0
  },
  modalSubtitle: {
    fontSize: '13px',
    color: '#64748B',
    margin: '4px 0 0'
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: '20px',
    color: '#94A3B8',
    cursor: 'pointer',
    padding: '4px 8px'
  },
  modalForm: {
    display: 'flex',
    flexDirection: 'column'
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '16px'
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  label: {
    fontSize: '12px',
    fontWeight: '800',
    color: '#334155'
  },
  input: {
    padding: '9px 12px',
    borderRadius: 'var(--radius-md, 8px)',
    border: '1.5px solid #CBD5E1',
    fontSize: '13px',
    outline: 'none',
    backgroundColor: '#FFFDF9'
  },
  textarea: {
    padding: '9px 12px',
    borderRadius: 'var(--radius-md, 8px)',
    border: '1.5px solid #CBD5E1',
    fontSize: '13px',
    outline: 'none',
    resize: 'vertical',
    fontFamily: 'inherit',
    backgroundColor: '#FFFDF9'
  },
  tipText: {
    fontSize: '11px',
    color: '#94A3B8',
    fontWeight: '400',
    marginLeft: '6px'
  },
  imagePreviewRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginTop: '6px'
  },
  imagePreview: {
    width: '48px',
    height: '48px',
    borderRadius: '8px',
    objectFit: 'cover',
    border: '1px solid #E2E8F0'
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '24px',
    paddingTop: '16px',
    borderTop: '1px solid #F1F5F9'
  }
};

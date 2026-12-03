import { arataMesaj } from "../components/dialogHelper.jsx";
import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { echipamenteApi, rezervariApi } from '../api/client'

export default function OperatorStocuriPage({ utilizatorCurent }) {
  const navigate = useNavigate()

  // Stare date echipamente și alerte
  const [echipamente, setEchipamente] = useState([])
  const [categorii, setCategorii] = useState([])
  const [alerteRetur, setAlerteRetur] = useState([])
  const [seIncarca, setSeIncarca] = useState(true)
  const [eroare, setEroare] = useState('')
  const [mesajSucces, setMesajSucces] = useState('')

  // Filtre
  const [cautare, setCautare] = useState('')
  const [categorieFiltru, setCategorieFiltru] = useState('Toate')
  const [doarCritic, setDoarCritic] = useState(false)

  // Stare locală de editare stoc/status per echipament
  // { [id]: { stoc_total: number, stoc_disponibil: number, status: string, modificat: boolean, seSalveaza: boolean } }
  const [stareEditare, setStareEditare] = useState({})

  // Verificare rol de acces
  useEffect(() => {
    if (!utilizatorCurent) {
      navigate('/login')
      return
    }
    if (utilizatorCurent.rol !== 'operator' && utilizatorCurent.rol !== 'admin') {
      navigate('/')
    }
  }, [utilizatorCurent, navigate])

  // Încărcare date: echipamente, categorii, alerte retur
  const incarcaDate = async () => {
    try {
      setSeIncarca(true)
      setEroare('')

      const [resEchipamente, resCategorii, resRezervari] = await Promise.all([
        echipamenteApi.listeaza(),
        echipamenteApi.categorii().catch(() => ({ categorii: [] })),
        rezervariApi.toate({ status: 'returnata' }).catch(() => ({ rezervari: [] }))
      ])

      const listaEchip = resEchipamente?.echipamente || []
      setEchipamente(listaEchip)

      if (resCategorii && Array.isArray(resCategorii.categorii)) {
        setCategorii(resCategorii.categorii)
      }

      // Inițializare stare editare locală
      const stareInit = {}
      listaEchip.forEach((e) => {
        stareInit[e.id] = {
          stoc_total: Number(e.stoc_total) || 0,
          stoc_disponibil: Number(e.stoc_disponibil) || 0,
          status: e.status || 'disponibil',
          modificat: false,
          seSalveaza: false
        }
      })
      setStareEditare(stareInit)

      // Identificare alerte retur cu observații de daune / garanție reținută / piese lipsă
      const listaRez = resRezervari?.rezervari || []
      const alerte = listaRez.filter((r) => {
        const obs = (r.observatii || '').toLowerCase()
        return (
          obs.includes('reținut') ||
          obs.includes('retinut') ||
          obs.includes('lipsă') ||
          obs.includes('lipsa') ||
          obs.includes('daune') ||
          obs.includes('avari') ||
          obs.includes('deterior') ||
          obs.includes('zgariet') ||
          obs.includes('spart')
        )
      })
      setAlerteRetur(alerte)
    } catch (err) {
      console.error('Eroare la încărcarea datelor de stocuri:', err)
      setEroare(err.message || 'Nu s-au putut încărca echipamentele din baza de date.')
    } finally {
      setSeIncarca(false)
    }
  }

  useEffect(() => {
    if (utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin')) {
      incarcaDate()
    }
  }, [utilizatorCurent])

  // Modificare valori în formularul inline cu plafonare strictă stoc_disponibil <= stoc_total
  const handleSchimbaCamp = async (id, camp, valoare) => {
    setStareEditare((prev) => {
      const curent = prev[id] || {}
      let val = valoare
      let stocTot = curent.stoc_total !== undefined ? curent.stoc_total : 0
      let stocDisp = curent.stoc_disponibil !== undefined ? curent.stoc_disponibil : 0

      if (camp === 'stoc_total') {
        const nouTotal = Math.max(0, parseInt(valoare, 10) || 0)
        stocTot = nouTotal
        stocDisp = Math.min(stocDisp, nouTotal)
        return {
          ...prev,
          [id]: {
            ...curent,
            stoc_total: stocTot,
            stoc_disponibil: stocDisp,
            modificat: true
          }
        }
      }

      if (camp === 'stoc_disponibil') {
        const nouDisp = Math.max(0, parseInt(valoare, 10) || 0)
        stocDisp = Math.min(nouDisp, stocTot)
        return {
          ...prev,
          [id]: {
            ...curent,
            stoc_disponibil: stocDisp,
            modificat: true
          }
        }
      }

      return {
        ...prev,
        [id]: {
          ...curent,
          [camp]: val,
          modificat: true
        }
      }
    })
  }

  // Incrementare / decrementare rapidă cu respectare stoc_disponibil <= stoc_total
  const handleAjusteazaNumar = async (id, camp, delta) => {
    setStareEditare((prev) => {
      const curent = prev[id] || {}
      let stocTot = curent.stoc_total !== undefined ? curent.stoc_total : 0
      let stocDisp = curent.stoc_disponibil !== undefined ? curent.stoc_disponibil : 0

      if (camp === 'stoc_total') {
        const nouTotal = Math.max(0, stocTot + delta)
        stocTot = nouTotal
        // Dacă totalul scade sub disponibil, scădem și disponibilul
        stocDisp = Math.min(stocDisp, nouTotal)
        return {
          ...prev,
          [id]: {
            ...curent,
            stoc_total: stocTot,
            stoc_disponibil: stocDisp,
            modificat: true
          }
        }
      }

      if (camp === 'stoc_disponibil') {
        // Nu permitem depășirea stocului total
        const nouDisp = Math.min(stocTot, Math.max(0, stocDisp + delta))
        return {
          ...prev,
          [id]: {
            ...curent,
            stoc_disponibil: nouDisp,
            modificat: true
          }
        }
      }

      return prev
    })
  }

  // Salvare modificări stoc și status pe un echipament
  const handleSalveazaEchipament = async (id, numeEchipament) => {
    const editat = stareEditare[id]
    if (!editat) return

    if (editat.stoc_disponibil > editat.stoc_total) {
      await arataMesaj(`Eroare de validare: Stocul disponibil (${editat.stoc_disponibil}) nu poate fi mai mare decât stocul total (${editat.stoc_total})!`)
      return
    }

    try {
      setStareEditare((prev) => ({
        ...prev,
        [id]: { ...prev[id], seSalveaza: true }
      }))

      await echipamenteApi.actualizeazaStoc(id, {
        stoc_total: editat.stoc_total,
        stoc_disponibil: editat.stoc_disponibil,
        status: editat.status
      })

      // Actualizează lista globală de echipamente
      setEchipamente((prev) =>
        prev.map((e) =>
          e.id === id
            ? {
                ...e,
                stoc_total: editat.stoc_total,
                stoc_disponibil: editat.stoc_disponibil,
                status: editat.status
              }
            : e
        )
      )

      setStareEditare((prev) => ({
        ...prev,
        [id]: { ...prev[id], modificat: false, seSalveaza: false }
      }))

      setMesajSucces(`Stocul și statusul pentru „${numeEchipament}” au fost actualizate cu succes!`)
      setTimeout(() => setMesajSucces(''), 4000)
    } catch (err) {
      console.error('Eroare la salvare stoc:', err)
      await arataMesaj(`Eroare la salvare: ${err.message}`)
      setStareEditare((prev) => ({
        ...prev,
        [id]: { ...prev[id], seSalveaza: false }
      }))
    }
  }

  // Calcul KPI statistici
  const kpiStats = useMemo(() => {
    let totalUnitati = 0
    let totalDisponibile = 0
    let totalLaClienti = 0
    let echipamenteCriticeSauMentenanta = 0

    echipamente.forEach((e) => {
      const tot = Number(e.stoc_total) || 0
      const disp = Number(e.stoc_disponibil) || 0
      totalUnitati += tot
      totalDisponibile += disp
      totalLaClienti += Math.max(0, tot - disp)

      if (disp <= 1 || e.status !== 'disponibil') {
        echipamenteCriticeSauMentenanta++
      }
    })

    return {
      totalUnitati,
      totalDisponibile,
      totalLaClienti,
      echipamenteCriticeSauMentenanta
    }
  }, [echipamente])

  // Filtrare echipamente
  const echipamenteFiltrate = useMemo(() => {
    return echipamente.filter((e) => {
      const matchCautare =
        !cautare.trim() ||
        (e.nume || '').toLowerCase().includes(cautare.toLowerCase()) ||
        (e.cod_echipament || '').toLowerCase().includes(cautare.toLowerCase()) ||
        (e.marca || '').toLowerCase().includes(cautare.toLowerCase()) ||
        (e.categorie || '').toLowerCase().includes(cautare.toLowerCase())

      const matchCategorie = categorieFiltru === 'Toate' || e.categorie === categorieFiltru

      const esteCritic = (Number(e.stoc_disponibil) || 0) <= 1 || e.status !== 'disponibil'
      const matchCritic = !doarCritic || esteCritic

      return matchCautare && matchCategorie && matchCritic
    })
  }, [echipamente, cautare, categorieFiltru, doarCritic])

  const formateazaData = async (dataStr) => {
    if (!dataStr) return '-'
    const d = new Date(dataStr)
    return d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' })
  }

  return (
    <div style={styles.page}>
      {/* 1. Header panou & sub-navigație ghișeu */}
      <div style={styles.headerCard}>
        <div style={styles.headerMain}>
          <div>
            <div style={styles.headerOverline}>
              <span>RENTAL DESK OPERATIONS</span>
              <span style={styles.headerDot}>•</span>
              <span style={styles.roleTag}>ROL: {utilizatorCurent?.rol?.toUpperCase() || 'OPERATOR'}</span>
            </div>
            <h1 style={styles.headerTitle}>Gestiune Stocuri & Serii</h1>
            <p style={styles.headerSubtitle}>
              Monitorizare inventar fizic, ajustare stocuri disponibile vs. totale, alerte de mentenanță și suplinire accesorii după retururi.
            </p>
          </div>

          <button onClick={incarcaDate} style={styles.refreshBtn} title="Reîmprospătează datele">
            <span style={styles.refreshIcon}>🔄</span>
            <span>Actualizează</span>
          </button>
        </div>

        {/* Sub-navigație activă între toate cele 3 pagini (Progresie cromatică caldă) */}
        <div style={styles.subnavContainer}>
          <button
            onClick={() => navigate('/operator')}
            style={{ ...styles.subnavTab, ...styles.subnavTab1Inactive }}
            title="Navighează la Pagina 1: Rezervări & Validare"
          >
            <span style={{ ...styles.tabStepNumber, backgroundColor: '#FFE4E6', color: '#E11D48' }}>1</span>
            <span>1. Rezervări & Validare</span>
          </button>
          <button
            onClick={() => navigate('/operator/predare-retur')}
            style={{ ...styles.subnavTab, ...styles.subnavTab2Inactive }}
            title="Navighează la Pagina 2: Predare & Retur Ghișeu"
          >
            <span style={{ ...styles.tabStepNumber, backgroundColor: '#FFEDD5', color: '#EA580C' }}>2</span>
            <span>2. Predare & Retur Ghișeu</span>
          </button>
          <button
            style={{ ...styles.subnavTab, ...styles.subnavTab3Active }}
            title="Pagina curentă: Gestiune Stocuri & Serii"
          >
            <span style={{ ...styles.tabStepNumber, backgroundColor: '#B45309', color: '#FFFFFF' }}>3</span>
            <span>3. Gestiune Stocuri & Serii</span>
          </button>
        </div>
      </div>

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

      {/* 2. Carduri KPI sus */}
      <div style={styles.kpiGrid}>
        <div style={{ ...styles.kpiCard, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>Total Unități în Inventar</span>
            <span style={{ ...styles.kpiBadge, background: '#F1F5F9', color: '#475569' }}>
              SUM(stoc_total)
            </span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#0F172A' }}>{kpiStats.totalUnitati}</div>
          <div style={styles.kpiFooter}>Toate exemplarele fizice înregistrate în sistem</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>Disponibile în Studio</span>
            <span style={{ ...styles.kpiBadge, background: '#DCFCE7', color: '#16A34A' }}>
              Pe raft
            </span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#16A34A' }}>{kpiStats.totalDisponibile}</div>
          <div style={styles.kpiFooter}>Pregătite imediat pentru închiriere și predare</div>
        </div>

        <div style={{ ...styles.kpiCard, borderColor: '#BAE6FD', backgroundColor: '#F0F9FF' }}>
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>La Clienți / În Curs</span>
            <span style={{ ...styles.kpiBadge, background: '#E0F2FE', color: '#0284C7' }}>
              Ieșite
            </span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#0284C7' }}>{kpiStats.totalLaClienti}</div>
          <div style={styles.kpiFooter}>Unități aflate pe teren sau blocate în rezervări active</div>
        </div>

        <div
          style={{
            ...styles.kpiCard,
            borderColor: doarCritic ? '#EF4444' : '#FECACA',
            backgroundColor: doarCritic ? '#FEF2F2' : '#FFF5F5',
            cursor: 'pointer'
          }}
          onClick={() => setDoarCritic((prev) => !prev)}
          title="Click pentru a filtra rapid echipamentele critice"
        >
          <div style={styles.kpiHeader}>
            <span style={styles.kpiTitle}>Mentenanță / Alertă Stoc</span>
            <span style={{ ...styles.kpiBadge, background: '#FEE2E2', color: '#DC2626' }}>
              {doarCritic ? 'Filtru activ' : 'Stoc ≤ 1 sau Service'}
            </span>
          </div>
          <div style={{ ...styles.kpiValue, color: '#DC2626' }}>
            {kpiStats.echipamenteCriticeSauMentenanta}
          </div>
          <div style={styles.kpiFooter}>Click pentru a comuta filtrul rapid de alertă</div>
        </div>
      </div>

      {/* 3. Secțiune Alerte Retur & Necesități Suplinire */}
      <div style={styles.alertSection}>
        <div style={styles.alertHeader}>
          <div style={styles.alertHeaderTitleWrapper}>
            <span style={styles.alertIcon}>⚠️</span>
            <div>
              <h2 style={styles.alertSectionTitle}>Alerte Retur & Necesități Suplinire Piese / Accesorii</h2>
              <p style={styles.alertSectionSubtitle}>
                Înregistrări de la ghișeu cu daune raportate, garanții reținute sau piese lipsă constatate la returul recent.
              </p>
            </div>
          </div>
          <span style={styles.alertCountBadge}>
            {alerteRetur.length} {alerteRetur.length === 1 ? 'incident raportat' : 'incidente raportate'}
          </span>
        </div>

        {alerteRetur.length === 0 ? (
          <div style={styles.alertEmptyBox}>
            <span style={styles.alertEmptyIcon}>✨</span>
            <div>
              <div style={styles.alertEmptyTitle}>Niciun incident sau reținere de garanție înregistrată recent</div>
              <div style={styles.alertEmptyText}>
                Toate retururile recente au fost recepționate intacte. Nu există echipamente blocate din cauza daunelor la retur.
              </div>
            </div>
          </div>
        ) : (
          <div style={styles.alertList}>
            {alerteRetur.map((rez) => (
              <div key={rez.id} style={styles.alertCard}>
                <div style={styles.alertCardTop}>
                  <div style={styles.alertCardMeta}>
                    <span style={styles.alertCode}>{rez.cod_rezervare}</span>
                    <span style={styles.alertClient}>{rez.client_nume || 'Client'}</span>
                    {rez.client_telefon && <span style={styles.alertPhone}>📞 {rez.client_telefon}</span>}
                    <span style={styles.alertDate}>Data retur: {formateazaData(rez.data_predare)}</span>
                  </div>
                  <span style={styles.alertStatusBadge}>Retur cu Reținere</span>
                </div>

                <div style={styles.alertObservationBox}>
                  <strong>Notă Ghișeu Retur:</strong> {rez.observatii}
                </div>

                {rez.articole && rez.articole.length > 0 && (
                  <div style={styles.alertEquipmentTags}>
                    <span style={styles.alertEquipmentLabel}>Echipamente vizate în comandă:</span>
                    {rez.articole.map((art) => (
                      <span key={art.id} style={styles.alertEquipmentChip}>
                        {art.echipament_nume} ({art.cantitate} buc)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Bară de Căutare & Filtrare Inventar */}
      <div style={styles.filtersBar}>
        <div style={styles.searchBox}>
          <span style={styles.searchIcon}>🔍</span>
          <input
            type="text"
            placeholder="Caută după nume echipament, cod, brand..."
            value={cautare}
            onChange={(e) => setCautare(e.target.value)}
            style={styles.searchInput}
          />
          {cautare && (
            <button onClick={() => setCautare('')} style={styles.clearSearchBtn} title="Șterge căutarea">
              ✕
            </button>
          )}
        </div>

        <div style={styles.filtersRight}>
          <div style={styles.filterGroup}>
            <label style={styles.filterLabel}>Categorie:</label>
            <select
              value={categorieFiltru}
              onChange={(e) => setCategorieFiltru(e.target.value)}
              style={styles.filterSelect}
            >
              <option value="Toate">Toate Categoriile</option>
              {categorii.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setDoarCritic((prev) => !prev)}
            style={{
              ...styles.criticToggleBtn,
              backgroundColor: doarCritic ? '#FEF2F2' : '#FFFFFF',
              borderColor: doarCritic ? '#EF4444' : '#E2E8F0',
              color: doarCritic ? '#DC2626' : '#475569'
            }}
          >
            <span>{doarCritic ? '🔴' : '⚪'}</span>
            <span>Doar Stoc Critic / Mentenanță</span>
          </button>
        </div>
      </div>

      {/* 5. Tabel interactiv de Inventar & Stocuri */}
      <div style={styles.tableCard}>
        <div style={styles.tableCardHeader}>
          <div>
            <h2 style={styles.tableCardTitle}>Inventar Echipamente & Ajustare Stocuri</h2>
            <p style={styles.tableCardSubtitle}>
              Afișare {echipamenteFiltrate.length} din {echipamente.length} produse înregistrate
            </p>
          </div>
        </div>

        {seIncarca ? (
          <div style={styles.loadingBox}>
            <span style={styles.spinner}>⏳</span>
            <span>Se încarcă echipamentele din baza de date...</span>
          </div>
        ) : echipamenteFiltrate.length === 0 ? (
          <div style={styles.emptyBox}>
            <span style={styles.emptyIcon}>📦</span>
            <div style={styles.emptyTitle}>Nu s-au găsit echipamente conform filtrelor selectate</div>
            <div style={styles.emptySubtitle}>Încearcă să resetezi căutarea sau filtrele de categorie.</div>
          </div>
        ) : (
          <div style={styles.tableResponsive}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={styles.th}>Echipament</th>
                  <th style={styles.th}>Garanție & Stoc</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Disponibil</th>
                  <th style={{ ...styles.th, textAlign: 'center' }}>Total</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Status & Salvare</th>
                </tr>
              </thead>
              <tbody>
                {echipamenteFiltrate.map((item) => {
                  const editat = stareEditare[item.id] || {
                    stoc_total: item.stoc_total,
                    stoc_disponibil: item.stoc_disponibil,
                    status: item.status,
                    modificat: false,
                    seSalveaza: false
                  }

                  const total = editat.stoc_total
                  const disp = editat.stoc_disponibil
                  const procent = total > 0 ? Math.min(100, Math.round((disp / total) * 100)) : 0

                  // Culoare nivel stoc
                  let baraCuloare = '#10B981'
                  let badgeBg = '#DCFCE7'
                  let badgeColor = '#16A34A'
                  let textNivel = 'Optim'

                  if (disp === 0) {
                    baraCuloare = '#EF4444'
                    badgeBg = '#FEE2E2'
                    badgeColor = '#DC2626'
                    textNivel = 'Epuizat'
                  } else if (disp === 1) {
                    baraCuloare = '#F59E0B'
                    badgeBg = '#FEF3C7'
                    badgeColor = '#D97706'
                    textNivel = 'Critic (1 buc)'
                  } else if (procent <= 50) {
                    baraCuloare = '#0284C7'
                    badgeBg = '#E0F2FE'
                    badgeColor = '#0284C7'
                    textNivel = 'Moderat'
                  }

                  return (
                    <tr key={item.id} style={styles.tableRow}>
                      {/* 1. Echipament: Imagine + Nume + Cod + Categorie */}
                      <td style={styles.td}>
                        <div style={styles.productCell}>
                          <div style={styles.imageWrapper}>
                            {item.imagine_url ? (
                              <img
                                src={item.imagine_url}
                                alt={item.nume}
                                style={styles.productImg}
                                onError={(e) => {
                                  e.target.style.display = 'none'
                                }}
                              />
                            ) : (
                              <span style={styles.noImgIcon}>📷</span>
                            )}
                          </div>
                          <div style={styles.productInfoBox}>
                            <div style={styles.productName}>{item.nume}</div>
                            <div style={styles.productMetaRow}>
                              <span style={styles.codeBadge}>{item.cod_echipament || `EQ-${item.id}`}</span>
                              <span style={styles.categoryText}>• {item.categorie}</span>
                              {item.marca && <span style={styles.productBrand}>• {item.marca}</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Garanție & Stoc */}
                      <td style={styles.td}>
                        <div style={styles.warrantyBox}>
                          <div style={styles.warrantyText}>Garanție: {Number(item.garantie || 0)} lei</div>
                          <div style={styles.progressContainer}>
                            <div style={styles.progressTop}>
                              <span style={{ ...styles.levelBadge, backgroundColor: badgeBg, color: badgeColor }}>
                                {textNivel}
                              </span>
                              <span style={styles.progressQtyText}>
                                {disp} / {total} buc. ({procent}%)
                              </span>
                            </div>
                            <div style={styles.progressBarTrack}>
                              <div
                                style={{
                                  ...styles.progressBarFill,
                                  width: `${procent}%`,
                                  backgroundColor: baraCuloare
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 3. Disponibil (Controale +/- cu span vizibil între butoane) */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <div style={styles.controlBoxColumn}>
                          <span style={styles.controlColumnLabel}>Disponibil</span>
                          <div style={styles.counterWrapper}>
                            <button
                              type="button"
                              onClick={() => handleAjusteazaNumar(item.id, 'stoc_disponibil', -1)}
                              disabled={disp <= 0}
                              style={{ ...styles.stepBtn, ...(disp <= 0 ? styles.stepBtnDisabled : {}) }}
                              title="Scade stoc disponibil"
                            >
                              −
                            </button>
                            <span className="min-w-[2rem] text-center font-bold text-slate-900 select-none" style={styles.counterValueSpan}>
                              {disp}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAjusteazaNumar(item.id, 'stoc_disponibil', 1)}
                              disabled={disp >= total}
                              style={{ ...styles.stepBtn, ...(disp >= total ? styles.stepBtnDisabled : {}) }}
                              title={disp >= total ? 'Stocul disponibil nu poate depăși stocul total' : 'Crește stoc disponibil'}
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* 4. Total (Controale +/- cu span vizibil între butoane) */}
                      <td style={{ ...styles.td, textAlign: 'center' }}>
                        <div style={styles.controlBoxColumn}>
                          <span style={styles.controlColumnLabel}>Total</span>
                          <div style={styles.counterWrapper}>
                            <button
                              type="button"
                              onClick={() => handleAjusteazaNumar(item.id, 'stoc_total', -1)}
                              disabled={total <= 0}
                              style={{ ...styles.stepBtn, ...(total <= 0 ? styles.stepBtnDisabled : {}) }}
                              title="Scade stoc total"
                            >
                              −
                            </button>
                            <span className="min-w-[2rem] text-center font-bold text-slate-900 select-none" style={styles.counterValueSpan}>
                              {total}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAjusteazaNumar(item.id, 'stoc_total', 1)}
                              style={styles.stepBtn}
                              title="Crește stoc total"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </td>

                      {/* 5. Status Operațional & Buton Salvare */}
                      <td style={{ ...styles.td, textAlign: 'right' }}>
                        <div style={styles.statusAndActionWrapper}>
                          <select
                            value={editat.status}
                            onChange={(e) => handleSchimbaCamp(item.id, 'status', e.target.value)}
                            style={{
                              ...styles.statusSelect,
                              backgroundColor:
                                editat.status === 'disponibil'
                                  ? '#F0FDF4'
                                  : editat.status === 'mentenanta'
                                  ? '#FFFBEB'
                                  : '#FEF2F2',
                              color:
                                editat.status === 'disponibil'
                                  ? '#16A34A'
                                  : editat.status === 'mentenanta'
                                  ? '#D97706'
                                  : '#DC2626',
                              borderColor:
                                editat.status === 'disponibil'
                                  ? '#BBF7D0'
                                  : editat.status === 'mentenanta'
                                  ? '#FDE68A'
                                  : '#FECACA'
                            }}
                          >
                            <option value="disponibil">🟢 Disponibil</option>
                            <option value="mentenanta">🟠 Mentenanță</option>
                            <option value="indisponibil">🔴 Indisponibil</option>
                          </select>

                          <button
                            type="button"
                            onClick={() => handleSalveazaEchipament(item.id, item.nume)}
                            disabled={!editat.modificat || editat.seSalveaza}
                            style={{
                              ...styles.saveBtn,
                              ...(editat.modificat ? styles.saveBtnActive : styles.saveBtnDisabled)
                            }}
                          >
                            {editat.seSalveaza ? '...' : editat.modificat ? '💾 Salvează' : 'Actualizat'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// Stiluri vizuale RentCam consecvente cu OperatorDashboardPage și OperatorPredareReturPage
const styles = {
  page: {
    maxWidth: '1440px',
    margin: '0 auto',
    padding: '24px 20px 60px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    color: '#0F172A'
  },
  headerCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderRadius: '16px',
    padding: '24px 28px',
    marginBottom: '24px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
  },
  headerMain: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '20px',
    marginBottom: '20px',
    flexWrap: 'wrap'
  },
  headerOverline: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '11px',
    fontWeight: '700',
    letterSpacing: '0.08em',
    color: '#64748B',
    marginBottom: '6px'
  },
  headerDot: {
    color: '#CBD5E1'
  },
  roleTag: {
    backgroundColor: '#FEF3C7',
    color: '#92400E',
    padding: '2px 8px',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '700'
  },
  headerTitle: {
    fontSize: '26px',
    fontWeight: '800',
    color: '#0F172A',
    margin: '0 0 6px 0',
    letterSpacing: '-0.02em'
  },
  headerSubtitle: {
    fontSize: '14px',
    color: '#64748B',
    margin: 0,
    maxWidth: '750px',
    lineHeight: 1.5
  },
  refreshBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#F8FAFC',
    border: '1px solid #CBD5E1',
    borderRadius: '8px',
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: '600',
    color: '#334155',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  refreshIcon: {
    fontSize: '14px'
  },
  subnavContainer: {
    display: 'flex',
    gap: '10px',
    borderTop: '1px solid #F1F5F9',
    paddingTop: '16px',
    flexWrap: 'wrap'
  },
  subnavTab: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 18px',
    borderRadius: '8px',
    fontSize: '13px',
    fontWeight: '700',
    border: '1.5px solid transparent',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  subnavTab1Inactive: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
    color: '#E11D48'
  },
  subnavTab2Inactive: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FED7AA',
    color: '#EA580C'
  },
  subnavTab3Active: {
    backgroundColor: '#D97706',
    borderColor: '#B45309',
    color: '#FFFFFF',
    fontWeight: '800'
  },
  tabStepNumber: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '20px',
    height: '20px',
    borderRadius: '50%',
    backgroundColor: 'rgba(255,255,255,0.2)',
    fontSize: '11px',
    fontWeight: '700'
  },
  successBanner: {
    backgroundColor: '#F0FDF4',
    border: '1px solid #BBF7D0',
    color: '#15803D',
    padding: '14px 18px',
    borderRadius: '10px',
    marginBottom: '20px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '14px',
    fontWeight: '600'
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    border: '1px solid #FECACA',
    color: '#B91C1C',
    padding: '14px 18px',
    borderRadius: '10px',
    marginBottom: '20px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    fontSize: '14px',
    fontWeight: '600'
  },
  bannerIcon: {
    fontSize: '18px'
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '16px',
    marginBottom: '28px'
  },
  kpiCard: {
    borderRadius: '14px',
    border: '1px solid',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
    transition: 'transform 0.15s ease, box-shadow 0.15s ease'
  },
  kpiHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px'
  },
  kpiTitle: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#64748B'
  },
  kpiBadge: {
    fontSize: '10px',
    fontWeight: '700',
    padding: '3px 8px',
    borderRadius: '6px'
  },
  kpiValue: {
    fontSize: '32px',
    fontWeight: '800',
    lineHeight: 1.1,
    marginBottom: '8px'
  },
  kpiFooter: {
    fontSize: '12px',
    color: '#64748B',
    lineHeight: 1.4
  },
  alertSection: {
    backgroundColor: '#FFFFFF',
    border: '1px solid #FED7AA',
    borderRadius: '16px',
    padding: '24px',
    marginBottom: '28px',
    boxShadow: '0 1px 3px rgba(249, 115, 22, 0.05)'
  },
  alertHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '16px',
    flexWrap: 'wrap',
    gap: '12px'
  },
  alertHeaderTitleWrapper: {
    display: 'flex',
    gap: '12px',
    alignItems: 'flex-start'
  },
  alertIcon: {
    fontSize: '24px'
  },
  alertSectionTitle: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#9A3412',
    margin: '0 0 4px 0'
  },
  alertSectionSubtitle: {
    fontSize: '13px',
    color: '#7C2D12',
    margin: 0
  },
  alertCountBadge: {
    backgroundColor: '#FFEDD5',
    color: '#C2410C',
    fontSize: '12px',
    fontWeight: '700',
    padding: '4px 12px',
    borderRadius: '9999px',
    border: '1px solid #FDBA74'
  },
  alertEmptyBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '16px 20px',
    backgroundColor: '#FFF7ED',
    borderRadius: '10px',
    border: '1px dashed #FDBA74'
  },
  alertEmptyIcon: {
    fontSize: '24px'
  },
  alertEmptyTitle: {
    fontSize: '14px',
    fontWeight: '700',
    color: '#9A3412',
    marginBottom: '2px'
  },
  alertEmptyText: {
    fontSize: '13px',
    color: '#C2410C'
  },
  alertList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  alertCard: {
    backgroundColor: '#FFFBF5',
    border: '1px solid #FDBA74',
    borderRadius: '10px',
    padding: '16px'
  },
  alertCardTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '10px',
    flexWrap: 'wrap',
    gap: '8px'
  },
  alertCardMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexWrap: 'wrap',
    fontSize: '13px'
  },
  alertCode: {
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    padding: '2px 8px',
    borderRadius: '6px',
    border: '1px solid #E2E8F0'
  },
  alertClient: {
    fontWeight: '600',
    color: '#334155'
  },
  alertPhone: {
    color: '#64748B'
  },
  alertDate: {
    color: '#64748B',
    fontSize: '12px'
  },
  alertStatusBadge: {
    backgroundColor: '#FEE2E2',
    color: '#DC2626',
    fontSize: '11px',
    fontWeight: '700',
    padding: '3px 8px',
    borderRadius: '6px'
  },
  alertObservationBox: {
    backgroundColor: '#FFFFFF',
    padding: '10px 14px',
    borderRadius: '8px',
    border: '1px solid #FED7AA',
    fontSize: '13px',
    color: '#9A3412',
    lineHeight: 1.4,
    marginBottom: '8px'
  },
  alertEquipmentTags: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
    fontSize: '12px'
  },
  alertEquipmentLabel: {
    color: '#64748B',
    fontWeight: '600'
  },
  alertEquipmentChip: {
    backgroundColor: '#F1F5F9',
    color: '#334155',
    padding: '2px 8px',
    borderRadius: '4px',
    fontWeight: '500'
  },
  filtersBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '16px',
    marginBottom: '20px',
    flexWrap: 'wrap'
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    border: '1px solid #CBD5E1',
    borderRadius: '10px',
    padding: '6px 14px',
    flex: '1 1 320px',
    maxWidth: '480px'
  },
  searchIcon: {
    fontSize: '15px',
    color: '#94A3B8',
    marginRight: '8px'
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    width: '100%',
    fontSize: '13px',
    color: '#0F172A',
    backgroundColor: 'transparent'
  },
  clearSearchBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#94A3B8',
    fontSize: '12px',
    padding: '2px'
  },
  filtersRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap'
  },
  filterGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px'
  },
  filterLabel: {
    fontSize: '13px',
    fontWeight: '600',
    color: '#475569'
  },
  filterSelect: {
    padding: '8px 12px',
    borderRadius: '8px',
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    fontSize: '13px',
    color: '#0F172A',
    outline: 'none',
    cursor: 'pointer'
  },
  criticToggleBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    padding: '8px 14px',
    borderRadius: '8px',
    border: '1px solid',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.15s ease'
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    border: '1px solid #E2E8F0',
    borderRadius: '16px',
    overflow: 'hidden',
    boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
  },
  tableCardHeader: {
    padding: '20px 24px',
    borderBottom: '1px solid #F1F5F9'
  },
  tableCardTitle: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#0F172A',
    margin: '0 0 4px 0'
  },
  tableCardSubtitle: {
    fontSize: '13px',
    color: '#64748B',
    margin: 0
  },
  loadingBox: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '12px',
    padding: '60px 20px',
    color: '#64748B',
    fontSize: '14px'
  },
  spinner: {
    fontSize: '20px'
  },
  emptyBox: {
    textAlign: 'center',
    padding: '60px 20px',
    color: '#64748B'
  },
  emptyIcon: {
    fontSize: '36px',
    display: 'block',
    marginBottom: '12px'
  },
  emptyTitle: {
    fontSize: '15px',
    fontWeight: '700',
    color: '#334155',
    marginBottom: '4px'
  },
  emptySubtitle: {
    fontSize: '13px',
    color: '#94A3B8'
  },
  tableResponsive: {
    width: '100%',
    overflowX: 'auto'
  },
  table: {
    width: '100%',
    tableLayout: 'auto',
    borderCollapse: 'collapse',
    textAlign: 'left'
  },
  tableHeadRow: {
    backgroundColor: '#F8FAFC',
    borderBottom: '1px solid #E2E8F0'
  },
  th: {
    padding: '10px 12px',
    fontSize: '11px',
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    whiteSpace: 'nowrap'
  },
  tableRow: {
    borderBottom: '1px solid #F1F5F9',
    transition: 'background-color 0.1s ease'
  },
  td: {
    padding: '10px 12px',
    fontSize: '13px',
    verticalAlign: 'middle'
  },
  productCell: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    maxWidth: '320px'
  },
  productInfoBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    minWidth: 0
  },
  productMetaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    flexWrap: 'wrap'
  },
  imageWrapper: {
    width: '44px',
    height: '44px',
    borderRadius: '8px',
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid #E2E8F0',
    flexShrink: 0
  },
  productImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  noImgIcon: {
    fontSize: '18px',
    color: '#94A3B8'
  },
  productName: {
    fontWeight: '800',
    color: '#0F172A',
    fontSize: '13px',
    lineHeight: 1.3
  },
  productBrand: {
    fontSize: '11px',
    color: '#64748B'
  },
  codeBadge: {
    display: 'inline-block',
    fontSize: '10px',
    fontWeight: '800',
    color: '#0F172A',
    backgroundColor: '#F1F5F9',
    padding: '2px 6px',
    borderRadius: '4px',
    border: '1px solid #E2E8F0'
  },
  categoryText: {
    fontSize: '11px',
    color: '#64748B',
    fontWeight: '600'
  },
  warrantyBox: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px'
  },
  warrantyText: {
    fontWeight: '700',
    fontSize: '12px',
    color: '#334155',
    whiteSpace: 'nowrap'
  },
  progressContainer: {
    minWidth: '140px',
    maxWidth: '220px'
  },
  progressTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '4px',
    gap: '6px'
  },
  levelBadge: {
    fontSize: '10px',
    fontWeight: '700',
    padding: '2px 6px',
    borderRadius: '4px',
    whiteSpace: 'nowrap'
  },
  progressQtyText: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#0F172A',
    whiteSpace: 'nowrap'
  },
  progressBarTrack: {
    width: '100%',
    height: '6px',
    backgroundColor: '#F1F5F9',
    borderRadius: '9999px',
    overflow: 'hidden'
  },
  progressBarFill: {
    height: '100%',
    borderRadius: '9999px',
    transition: 'width 0.2s ease'
  },
  controlBoxColumn: {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px'
  },
  controlColumnLabel: {
    fontSize: '10px',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    color: '#64748B'
  },
  counterWrapper: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    backgroundColor: '#F8FAFC',
    border: '1.5px solid #CBD5E1',
    borderRadius: '8px',
    padding: '2px 6px'
  },
  counterValueSpan: {
    minWidth: '2rem',
    textAlign: 'center',
    fontWeight: '800',
    fontSize: '13px',
    color: '#0F172A',
    userSelect: 'none',
    opacity: 1
  },
  stepBtn: {
    width: '24px',
    height: '24px',
    borderRadius: '4px',
    border: '1px solid #CBD5E1',
    backgroundColor: '#FFFFFF',
    fontSize: '14px',
    fontWeight: '800',
    color: '#1E293B',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepBtnDisabled: {
    backgroundColor: '#F1F5F9',
    color: '#94A3B8',
    borderColor: '#E2E8F0',
    cursor: 'not-allowed'
  },
  statusAndActionWrapper: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '8px',
    whiteSpace: 'nowrap'
  },
  statusSelect: {
    padding: '6px 8px',
    borderRadius: '8px',
    border: '1px solid',
    fontSize: '12px',
    fontWeight: '700',
    outline: 'none',
    cursor: 'pointer',
    whiteSpace: 'nowrap'
  },
  saveBtn: {
    padding: '7px 12px',
    borderRadius: '8px',
    fontSize: '12px',
    fontWeight: '800',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    border: '1px solid transparent',
    whiteSpace: 'nowrap'
  },
  saveBtnActive: {
    backgroundColor: '#2563EB',
    color: '#FFFFFF',
    borderColor: '#1D4ED8',
    boxShadow: '0 1px 2px rgba(37, 99, 235, 0.2)'
  },
  saveBtnDisabled: {
    backgroundColor: '#F1F5F9',
    color: '#94A3B8',
    borderColor: '#E2E8F0',
    cursor: 'default'
  }
}

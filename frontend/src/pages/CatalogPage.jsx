import React, { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { echipamenteApi } from '../api/client'
import { ECHIPAMENTE_DEMO } from '../data/echipamenteDemo'
import { adaugaInCos, cantitateInCosPentruEchipament } from '../data/cosDemo'
import { arataMesaj } from '../components/dialogHelper.jsx'

const CATEGORII = ['Toate', 'Foto', 'Video Cinema', 'Audio & Podcast', 'Kit-uri']
const MONTURI = ['Toate monturile', 'Sony E', 'Canon RF', 'Universal']
const TIPURI_TARIF = [
  { id: '1 Zi', eticheta: '1 Zi (24h)' },
  { id: 'Weekend -25%', eticheta: 'Weekend -25% (Vin-Lun)' },
  { id: '7 Zile', eticheta: '7 Zile (Săptămână)' }
]

export default function CatalogPage({ utilizatorCurent }) {
  const navigate = useNavigate()
  const [listaEchipamente, setListaEchipamente] = useState([])
  const [seIncarca, setSeIncarca] = useState(true)
  const [eroareApi, setEroareApi] = useState('')

  const [categorieSelectata, setCategorieSelectata] = useState('Toate')
  const [monturaSelectata, setMonturaSelectata] = useState('Toate monturile')
  const [tipTarif, setTipTarif] = useState('1 Zi')
  const [cautareText, setCautareText] = useState('')
  const [feedbackAdaugat, setFeedbackAdaugat] = useState({}) // { [id]: boolean }

  // Încărcare date din MySQL prin API
  useEffect(() => {
    let montat = true

    async function incarcaEchipamente() {
      try {
        setSeIncarca(true)
        const date = await echipamenteApi.listeaza()
        if (montat && date && Array.isArray(date.echipamente)) {
          // Mapăm datele din tabela `echipamente` MySQL pe formatul folosit în componente
          const mapate = date.echipamente.map((item) => {
            const demoItem = ECHIPAMENTE_DEMO.find((d) => d.id === item.cod_echipament || d.nume === item.nume)
            return {
              id: item.id,
              cod_echipament: item.cod_echipament,
              nume: item.nume,
              categorie: item.categorie,
              marca: item.marca,
              montura: demoItem ? demoItem.montura : 'Universal',
              disponibile: item.stoc_disponibil,
              stoc_total: item.stoc_total,
              status: item.status || 'disponibil',
              pretZi: Number(item.pret_1_zi),
              pretWeekend: Number(item.pret_weekend),
              pretSaptamana: Number(item.pret_7_zile),
              garantie: Number(item.garantie),
              imagine_url: item.imagine_url || (demoItem ? demoItem.imagine_url : null),
              descriereScurta: item.descriere || (demoItem ? demoItem.descriereScurta : ''),
              descriereLunga: demoItem ? demoItem.descriereLunga : item.descriere,
              accesoriiIncluse: demoItem ? demoItem.accesoriiIncluse : ['Acumulator inclus', 'Geantă transport']
            }
          })
          setListaEchipamente(mapate)
        }
      } catch (err) {
        console.warn('Nu s-au putut prelua echipamentele din backend API, folosim date fallback:', err.message)
        setEroareApi('Nu s-a putut conecta la baza de date MySQL. Se afișează catalogul offline.')
        if (montat) {
          setListaEchipamente(ECHIPAMENTE_DEMO)
        }
      } finally {
        if (montat) setSeIncarca(false)
      }
    }

    incarcaEchipamente()
    return () => {
      montat = false
    }
  }, [])

  // Filtrare echipamente după text, categorie și montură
  const echipamenteFiltrate = useMemo(() => {
    return listaEchipamente.filter((echipament) => {
      const sePotrivesteText =
        (echipament.nume || '').toLowerCase().includes(cautareText.toLowerCase()) ||
        (echipament.descriereScurta || '').toLowerCase().includes(cautareText.toLowerCase())

      const sePotrivesteCategorie =
        categorieSelectata === 'Toate' || echipament.categorie === categorieSelectata

      const sePotrivesteMontura =
        monturaSelectata === 'Toate monturile' || echipament.montura === monturaSelectata

      return sePotrivesteText && sePotrivesteCategorie && sePotrivesteMontura
    })
  }, [listaEchipamente, cautareText, categorieSelectata, monturaSelectata])

  // Calculează prețul afișat în funcție de tariful selectat
  const obtinePretAfisat = (echipament) => {
    switch (tipTarif) {
      case 'Weekend -25%':
        return { valoare: echipament.pretWeekend, unitate: 'lei / weekend' }
      case '7 Zile':
        return { valoare: echipament.pretSaptamana, unitate: 'lei / săptămână' }
      case '1 Zi':
      default:
        return { valoare: echipament.pretZi, unitate: 'lei / zi' }
    }
  }

  // Adăugare în coș cu validare strictă a stocului disponibil real
  const handleAdaugaInCos = async (echipament) => {
    if ((echipament.status && echipament.status !== 'disponibil') || Number(echipament.disponibile) <= 0) {
      return
    }
    if (!utilizatorCurent) {
      navigate('/login')
      return
    }

    const stocDisponibil = Math.max(0, Number(echipament.disponibile ?? 0))
    const cantitateInCos = cantitateInCosPentruEchipament(echipament.id)
    if (cantitateInCos >= stocDisponibil || cantitateInCos + 1 > stocDisponibil) {
      await arataMesaj(
        `Nu mai sunt unități disponibile pentru "${echipament.nume}" (ai deja ${cantitateInCos} din ${stocDisponibil} disponibile în coș).`,
        'Stoc insuficient'
      )
      return
    }

    const rezultat = adaugaInCos(echipament, tipTarif, 1)
    if (!rezultat.ok) {
      await arataMesaj(
        `Nu mai sunt unități disponibile pentru "${echipament.nume}" (ai deja ${rezultat.cantitateInCos} din ${rezultat.stocDisponibil} disponibile în coș).`,
        'Stoc insuficient'
      )
      return
    }

    setFeedbackAdaugat((prev) => ({ ...prev, [echipament.id]: true }))

    setTimeout(() => {
      setFeedbackAdaugat((prev) => ({ ...prev, [echipament.id]: false }))
    }, 1500)
  }

  return (
    <div style={styles.container}>
      {/* Hero Banner cald - Rubin / Mahon / Portocaliu */}
      <section style={styles.heroBanner}>
        <div style={styles.heroLayout}>
          <div style={styles.heroContent}>
            <div style={styles.heroPill}>
              <span>⚡</span> Ridicare expres din hub în 15 minute
            </div>
            <h1 style={styles.heroTitle}>
              Echipamente Cinema & Foto <br />
              <span style={styles.heroHighlight}>Pentru Creatorii Independenți</span>
            </h1>
            <p style={styles.heroDescription}>
              Camere full-frame, obiective premium, lumini de studio și kit-uri audio complete. 
              Curățate, verificate și gata de producție cu accesorii incluse.
            </p>

            {/* Căutare rapidă direct în Hero */}
            <div style={styles.searchBox}>
              <span style={styles.searchIcon}>🔍</span>
              <input
                type="text"
                placeholder="Caută cameră, obiectiv, microfon sau kit..."
                value={cautareText}
                onChange={(e) => setCautareText(e.target.value)}
                style={styles.searchInput}
              />
            </div>

            {/* Beneficii cheie */}
            <div style={styles.benefitsRow}>
              <div style={styles.benefitItem}>
                <span>✨</span> Pachet Weekend: Vineri 16:00 – Luni 11:00 la preț promo
              </div>
              <div style={styles.benefitItem}>
                <span>🛡️</span> Garanție returnabilă rapid la verificare
              </div>
              <div style={styles.benefitItem}>
                <span>🎒</span> Genți de transport și acumulatori de rezervă incluși
              </div>
            </div>
          </div>

          {/* Carduri Hero Showcase în dreapta sus conectate la produse reale din catalog / S3 */}
          <div style={styles.heroShowcase}>
            <div style={styles.heroShowcaseHeader}>
              <span style={styles.heroShowcaseBadge}>⭐ TOP RECOMANDATE</span>
              <span style={styles.heroShowcaseSub}>Disponibile imediat</span>
            </div>
            <div style={styles.heroCardsCol}>
              {(listaEchipamente.slice(0, 3)).map((item) => {
                const s3PublicBase = import.meta.env.VITE_S3_PUBLIC_URL || '/rentcam-media';
                const s3DemoUrl = item.cod_echipament === 'eq_fx3'
                  ? `${s3PublicBase}/echipamente/demo-sony-fx3.webp`
                  : item.cod_echipament === 'eq_r5c'
                  ? `${s3PublicBase}/echipamente/demo-canon-r5c.webp`
                  : item.cod_echipament === 'eq_aputure_300d'
                  ? `${s3PublicBase}/echipamente/demo-aputure-300d.webp`
                  : null;
                const imagineAfisata = item.imagine_url || s3DemoUrl;

                return (
                  <Link
                    key={item.id}
                    to={`/equipment/${item.id}`}
                    style={styles.heroProductCard}
                  >
                    <div style={styles.heroProductThumbBox}>
                      {imagineAfisata ? (
                        <img
                          src={imagineAfisata}
                          alt={item.nume}
                          style={styles.heroProductThumbImg}
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.style.display = 'none';
                            if (e.target.parentNode) {
                              e.target.parentNode.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FDBA74" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3" ry="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';
                            }
                          }}
                        />
                      ) : (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FDBA74" stroke-width="2">
                          <rect x="3" y="3" width="18" height="18" rx="3" ry="3"></rect>
                          <circle cx="8.5" cy="8.5" r="1.5"></circle>
                          <polyline points="21 15 16 10 5 21"></polyline>
                        </svg>
                      )}
                    </div>
                    <div style={styles.heroProductDetails}>
                      <div style={styles.heroProductName}>{item.nume}</div>
                      <div style={styles.heroProductPrice}>
                        <strong>{item.pretZi} lei</strong> / zi • <span style={{ color: '#86EFAC' }}>● {item.disponibile} disp.</span>
                      </div>
                    </div>
                    <span style={styles.heroProductArrow}>→</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Bară unică aerisită de filtrare */}
      <section style={styles.filtersBar}>
        {/* Butoane categorii */}
        <div style={styles.categoriesGroup}>
          {CATEGORII.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategorieSelectata(cat)}
              style={{
                ...styles.categoryBtn,
                ...(categorieSelectata === cat ? styles.categoryBtnActive : {})
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Dropdown Montură */}
        <div style={styles.mountSelectGroup}>
          <select
            value={monturaSelectata}
            onChange={(e) => setMonturaSelectata(e.target.value)}
            style={styles.selectInput}
          >
            {MONTURI.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Comutator Tarif (1 Zi / Weekend / 7 Zile) */}
        <div style={styles.pricingSwitcher}>
          {TIPURI_TARIF.map((tarif) => (
            <button
              key={tarif.id}
              type="button"
              onClick={() => setTipTarif(tarif.id)}
              style={{
                ...styles.pricingBtn,
                ...(tipTarif === tarif.id ? styles.pricingBtnActive : {})
              }}
            >
              {tarif.eticheta}
            </button>
          ))}
        </div>
      </section>

      {eroareApi && (
        <div style={styles.apiWarning}>
          ℹ️ {eroareApi}
        </div>
      )}

      {/* Grid Echipamente */}
      {seIncarca ? (
        <div style={styles.emptyState}>
          <div style={styles.emptyIcon}>⏳</div>
          <h3 style={styles.emptyTitle}>Se încarcă catalogul RentCam din MySQL...</h3>
        </div>
      ) : echipamenteFiltrate.length === 0 ? (
        <div style={styles.emptyState}>
          <div style={styles.emptyIcon}>🔍</div>
          <h3 style={styles.emptyTitle}>Nu am găsit echipamente</h3>
          <p style={styles.emptyText}>
            Încearcă să schimbi termenul de căutare sau filtrele de categorie/montură.
          </p>
          <button
            type="button"
            onClick={() => {
              setCautareText('')
              setCategorieSelectata('Toate')
              setMonturaSelectata('Toate monturile')
            }}
            style={styles.resetFiltersBtn}
          >
            Resetează filtrele
          </button>
        </div>
      ) : (
        <div style={styles.equipmentGrid}>
          {echipamenteFiltrate.map((echipament) => {
            const pret = obtinePretAfisat(echipament)
            const adaugat = feedbackAdaugat[echipament.id]
            const esteIndisponibil = Boolean(echipament.status && echipament.status !== 'disponibil')
            const esteEpuizat = esteIndisponibil || Number(echipament.disponibile) <= 0
            const etichetaEpuizat =
              echipament.status === 'indisponibil'
                ? 'INDISPONIBIL'
                : echipament.status === 'mentenanta'
                ? 'MENTENANȚĂ'
                : 'EPUIZAT'

            return (
              <div key={echipament.id} style={styles.card}>
                {/* Header card cu badge-uri */}
                <div style={styles.cardHeader}>
                  <span style={styles.categoryBadge}>{echipament.categorie}</span>
                  <span
                    style={{
                      ...styles.availabilityBadge,
                      ...(esteEpuizat ? styles.availabilityBadgeOut : {})
                    }}
                  >
                    ● {esteEpuizat ? etichetaEpuizat : `${echipament.disponibile} disponibile`}
                  </span>
                </div>

                {/* Fotografie produs / thumbnail */}
                <Link to={`/equipment/${echipament.id}`} style={styles.cardMediaLink}>
                  <div style={styles.cardMediaBox}>
                    {echipament.imagine_url ? (
                      <img
                        src={echipament.imagine_url}
                        alt={echipament.nume}
                        style={{
                          ...styles.cardMediaImg,
                          ...(esteEpuizat ? { opacity: 0.45, filter: 'grayscale(55%)' } : {})
                        }}
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.style.display = 'none';
                          if (e.target.parentNode) {
                            e.target.parentNode.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#94A3B8;"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="3" ry="3"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg></div>';
                          }
                        }}
                      />
                    ) : (
                      <div style={{
                        ...styles.cardMediaPlaceholder,
                        ...(esteEpuizat ? { opacity: 0.45 } : {})
                      }}>
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="1.8">
                          <rect x="3" y="3" width="18" height="18" rx="3" ry="3"></rect>
                          <circle cx="8.5" cy="8.5" r="1.5"></circle>
                          <polyline points="21 15 16 10 5 21"></polyline>
                        </svg>
                      </div>
                    )}
                    {esteEpuizat && (
                      <div style={styles.outOfStockOverlay}>
                        <span style={styles.outOfStockBadge}>{etichetaEpuizat}</span>
                      </div>
                    )}
                  </div>
                </Link>

                {/* Titlu cu link spre pagina de detalii */}
                <Link to={`/equipment/${echipament.id}`} style={styles.cardTitleLink}>
                  <h3 style={styles.cardTitle}>{echipament.nume}</h3>
                </Link>

                <div style={styles.mountTag}>
                  Montură: <strong>{echipament.montura}</strong>
                </div>

                {/* Descriere */}
                <p style={styles.cardDescription}>{echipament.descriereScurta}</p>

                {/* Accesorii incluse preview */}
                <div style={styles.accessoriesPreview}>
                  <div style={styles.accessoriesTitle}>În geantă:</div>
                  <ul style={styles.accessoriesList}>
                    {echipament.accesoriiIncluse.slice(0, 3).map((item, idx) => (
                      <li key={idx} style={styles.accessoryItem}>
                        ✓ {item}
                      </li>
                    ))}
                    {echipament.accesoriiIncluse.length > 3 && (
                      <li style={styles.accessoryMore}>
                        + încă {echipament.accesoriiIncluse.length - 3} accesorii
                      </li>
                    )}
                  </ul>
                </div>

                {/* Zona de preț și acțiuni */}
                <div style={styles.cardFooter}>
                  <div>
                    <div style={styles.priceRow}>
                      <span style={styles.priceValue}>{pret.valoare}</span>
                      <span style={styles.priceUnit}>{pret.unitate}</span>
                    </div>
                    <div style={styles.depositLabel}>
                      Garanție: {echipament.garantie} lei
                    </div>
                  </div>

                  <div style={styles.actionsRow}>
                    <Link to={`/equipment/${echipament.id}`} style={styles.detailsBtn}>
                      Detalii
                    </Link>
                    <button
                      type="button"
                      disabled={esteEpuizat}
                      onClick={() => handleAdaugaInCos(echipament)}
                      style={{
                        ...styles.addToCartBtn,
                        ...(adaugat ? styles.addToCartBtnSuccess : {}),
                        ...(esteEpuizat ? styles.addToCartBtnDisabled : {})
                      }}
                    >
                      {esteEpuizat ? 'Indisponibil' : (adaugat ? '✓' : 'Adaugă')}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px'
  },
  heroBanner: {
    background: 'linear-gradient(135deg, #2C1316 0%, #581C1C 55%, #9A3412 100%)',
    border: '1.5px solid #78350F',
    borderRadius: 'var(--radius-xl)',
    padding: '36px 32px',
    color: '#FFFDF9',
    boxShadow: '0 16px 36px -10px rgba(88, 28, 28, 0.45)',
    position: 'relative',
    overflow: 'hidden'
  },
  heroLayout: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '32px',
    flexWrap: 'wrap'
  },
  heroShowcase: {
    background: 'rgba(28, 10, 12, 0.65)',
    border: '1px solid rgba(251, 146, 60, 0.3)',
    borderRadius: 'var(--radius-lg, 12px)',
    padding: '16px',
    minWidth: '290px',
    maxWidth: '340px',
    backdropFilter: 'blur(8px)',
    flex: '1'
  },
  heroShowcaseHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '12px'
  },
  heroShowcaseBadge: {
    fontSize: '11px',
    fontWeight: '800',
    color: '#FDBA74',
    letterSpacing: '0.5px'
  },
  heroShowcaseSub: {
    fontSize: '11px',
    color: '#FED7AA',
    opacity: 0.85
  },
  heroCardsCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px'
  },
  heroProductCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '8px 10px',
    background: 'rgba(255, 255, 255, 0.08)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: '8px',
    textDecoration: 'none',
    color: 'inherit',
    transition: 'all 0.2s ease'
  },
  heroProductThumbBox: {
    width: '44px',
    height: '44px',
    borderRadius: '6px',
    background: '#1E293B',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  heroProductThumbImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  heroProductDetails: {
    flex: 1,
    minWidth: 0
  },
  heroProductName: {
    fontSize: '13px',
    fontWeight: '700',
    color: '#FFFFFF',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },
  heroProductPrice: {
    fontSize: '11px',
    color: '#FED7AA',
    marginTop: '2px'
  },
  heroProductArrow: {
    color: '#F97316',
    fontWeight: '800',
    fontSize: '14px'
  },
  cardMediaLink: {
    textDecoration: 'none',
    display: 'block',
    marginBottom: '12px'
  },
  cardMediaBox: {
    position: 'relative',
    width: '100%',
    height: '180px',
    borderRadius: 'var(--radius-lg, 12px)',
    overflow: 'hidden',
    background: '#F8FAFC',
    border: '1px solid #E2E8F0',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  outOfStockOverlay: {
    position: 'absolute',
    inset: 0,
    background: 'rgba(15, 23, 42, 0.35)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none'
  },
  outOfStockBadge: {
    background: '#DC2626',
    color: '#FFFFFF',
    fontSize: '18px',
    fontWeight: '900',
    letterSpacing: '1.8px',
    padding: '8px 20px',
    borderRadius: 'var(--radius-md, 10px)',
    border: '2px solid #FFFFFF',
    boxShadow: '0 8px 24px rgba(220, 38, 38, 0.45)',
    textTransform: 'uppercase'
  },
  cardMediaImg: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    transition: 'transform 0.3s ease'
  },
  cardMediaPlaceholder: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
    color: '#94A3B8'
  },
  heroContent: {
    maxWidth: '680px',
    flex: '1.4'
  },
  heroPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    background: 'rgba(44, 19, 22, 0.75)',
    border: '1px solid rgba(251, 146, 60, 0.45)',
    color: '#FDBA74',
    fontSize: '13px',
    fontWeight: '800',
    padding: '6px 14px',
    borderRadius: 'var(--radius-full)',
    marginBottom: '16px'
  },
  heroTitle: {
    fontSize: '34px',
    lineHeight: 1.2,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: '-0.6px',
    marginBottom: '14px'
  },
  heroHighlight: {
    background: 'linear-gradient(135deg, #FDE68A 0%, #F97316 100%)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent'
  },
  heroDescription: {
    fontSize: '15px',
    color: '#FED7AA',
    lineHeight: 1.6,
    marginBottom: '22px'
  },
  searchBox: {
    position: 'relative',
    maxWidth: '540px',
    marginBottom: '20px'
  },
  searchIcon: {
    position: 'absolute',
    left: '14px',
    top: '50%',
    transform: 'translateY(-50%)',
    fontSize: '16px',
    color: 'var(--color-accent-orange)'
  },
  searchInput: {
    width: '100%',
    padding: '13px 18px 13px 44px',
    borderRadius: 'var(--radius-full)',
    border: '2px solid rgba(251, 146, 60, 0.5)',
    background: '#FFFFFF',
    fontSize: '14px',
    fontWeight: '600',
    color: 'var(--color-text)',
    boxShadow: '0 4px 16px rgba(0,0,0,0.15)'
  },
  benefitsRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '16px',
    fontSize: '13px',
    color: '#FFEDD5',
    fontWeight: '600'
  },
  benefitItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  filtersBar: {
    background: '#FFFFFF',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-xl)',
    padding: '14px 18px',
    boxShadow: 'var(--shadow-sm)',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '14px'
  },
  categoriesGroup: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px'
  },
  categoryBtn: {
    padding: '7px 14px',
    fontSize: '13px',
    fontWeight: '700',
    borderRadius: 'var(--radius-full)',
    border: '1.5px solid var(--color-border)',
    background: '#FFFDF9',
    color: 'var(--color-text-muted)'
  },
  categoryBtnActive: {
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    borderColor: 'transparent',
    boxShadow: '0 3px 10px rgba(225, 29, 72, 0.25)'
  },
  mountSelectGroup: {
    minWidth: '160px'
  },
  selectInput: {
    padding: '8px 14px',
    fontSize: '13px',
    fontWeight: '700',
    borderRadius: 'var(--radius-md)'
  },
  pricingSwitcher: {
    display: 'flex',
    gap: '4px',
    background: '#FFF7ED',
    padding: '4px',
    borderRadius: 'var(--radius-full)',
    border: '1.5px solid #FDBA74'
  },
  pricingBtn: {
    padding: '6px 12px',
    fontSize: '12px',
    fontWeight: '800',
    border: 'none',
    boxShadow: 'none',
    background: 'transparent',
    color: 'var(--color-text-muted)',
    borderRadius: 'var(--radius-full)'
  },
  pricingBtnActive: {
    background: '#FFFFFF',
    color: 'var(--color-primary)',
    boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
  },
  apiWarning: {
    background: '#FFFBEB',
    border: '1.5px solid #FCD34D',
    color: '#92400E',
    padding: '10px 14px',
    borderRadius: 'var(--radius-md)',
    fontSize: '13px',
    fontWeight: '700'
  },
  equipmentGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
    gap: '20px'
  },
  card: {
    background: '#FFFFFF',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-xl)',
    padding: '22px',
    boxShadow: 'var(--shadow-card)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    transition: 'all var(--motion-fast)'
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    marginBottom: '10px'
  },
  categoryBadge: {
    fontSize: '11px',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    padding: '4px 9px',
    borderRadius: 'var(--radius-sm)',
    background: '#FFF7ED',
    color: 'var(--color-accent-orange)',
    border: '1px solid #FDBA74'
  },
  availabilityBadge: {
    fontSize: '12px',
    fontWeight: '800',
    color: 'var(--color-success)',
    background: 'var(--color-success-bg)',
    padding: '3px 8px',
    borderRadius: 'var(--radius-full)'
  },
  availabilityBadgeOut: {
    color: '#B91C1C',
    background: '#FEE2E2',
    border: '1px solid #FECACA'
  },
  cardTitleLink: {
    textDecoration: 'none',
    color: 'inherit'
  },
  cardTitle: {
    fontSize: '17px',
    fontWeight: '800',
    color: 'var(--color-text)',
    marginBottom: '4px',
    transition: 'color var(--motion-fast)'
  },
  mountTag: {
    fontSize: '12px',
    color: 'var(--color-text-light)',
    marginBottom: '12px'
  },
  cardDescription: {
    fontSize: '13px',
    color: 'var(--color-text-muted)',
    lineHeight: 1.5,
    marginBottom: '14px'
  },
  accessoriesPreview: {
    background: '#FFFDF9',
    border: '1px solid var(--color-border-subtle)',
    borderRadius: 'var(--radius-md)',
    padding: '10px 12px',
    marginBottom: '16px'
  },
  accessoriesTitle: {
    fontSize: '11px',
    fontWeight: '800',
    textTransform: 'uppercase',
    color: 'var(--color-text-muted)',
    marginBottom: '6px'
  },
  accessoriesList: {
    listStyle: 'none',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    padding: 0,
    margin: 0
  },
  accessoryItem: {
    fontSize: '12px',
    color: 'var(--color-text)',
    fontWeight: '600'
  },
  accessoryMore: {
    fontSize: '11px',
    color: 'var(--color-accent-orange)',
    fontWeight: '700',
    marginTop: '2px'
  },
  cardFooter: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    paddingTop: '14px',
    borderTop: '1.5px dashed var(--color-border)'
  },
  priceRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '4px'
  },
  priceValue: {
    fontSize: '20px',
    fontWeight: '900',
    color: 'var(--color-text)',
    letterSpacing: '-0.5px'
  },
  priceUnit: {
    fontSize: '12px',
    fontWeight: '700',
    color: 'var(--color-text-muted)'
  },
  depositLabel: {
    fontSize: '11px',
    fontWeight: '600',
    color: 'var(--color-text-light)'
  },
  actionsRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  detailsBtn: {
    textDecoration: 'none',
    padding: '8px 12px',
    fontSize: '12px',
    fontWeight: '800',
    borderRadius: 'var(--radius-md)',
    background: '#FFFDF9',
    color: 'var(--color-text)',
    border: '1.5px solid var(--color-border)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all var(--motion-fast)'
  },
  addToCartBtn: {
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    border: 'none',
    padding: '9px 14px',
    fontSize: '13px',
    fontWeight: '800',
    borderRadius: 'var(--radius-md)',
    boxShadow: '0 3px 10px rgba(225, 29, 72, 0.25)',
    transition: 'all var(--motion-fast)'
  },
  addToCartBtnSuccess: {
    background: '#15803D',
    boxShadow: '0 3px 10px rgba(21, 128, 61, 0.3)'
  },
  addToCartBtnDisabled: {
    background: '#E2E8F0',
    color: '#64748B',
    boxShadow: 'none',
    cursor: 'not-allowed'
  },
  emptyState: {
    background: '#FFFFFF',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-xl)',
    padding: '48px 24px',
    textAlign: 'center',
    boxShadow: 'var(--shadow-card)'
  },
  emptyIcon: {
    fontSize: '36px',
    marginBottom: '12px'
  },
  emptyTitle: {
    fontSize: '18px',
    fontWeight: '800',
    color: 'var(--color-text)',
    marginBottom: '6px'
  },
  emptyText: {
    fontSize: '13px',
    color: 'var(--color-text-muted)',
    marginBottom: '16px'
  },
  resetFiltersBtn: {
    padding: '8px 16px',
    fontSize: '13px'
  }
}

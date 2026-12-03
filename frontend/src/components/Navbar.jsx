// frontend/src/components/Navbar.jsx — Bara de navigație principală RentCam
import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { logoutUtilizator } from '../data/utilizatoriDemo'
import { numarProduseCos, golesteCos, NUME_EVENIMENT_COS } from '../data/cosDemo'

// Funcție utilitară pentru calculul dinamic al inițialelor reale (ex. "Ana Balici" -> "AB")
function obtineInitiale(user) {
  if (!user) return 'CL'
  // Dacă există nume și prenume separate
  if (user.prenume && user.nume) {
    const p = String(user.prenume).trim()
    const n = String(user.nume).trim()
    if (p && n) return `${p[0]}${n[0]}`.toUpperCase()
  }
  // Din câmpul nume complet sau nume_complet
  const numeText = String(user.nume || user.nume_complet || '').trim()
  if (numeText) {
    const parti = numeText.split(/\s+/).filter(Boolean)
    if (parti.length >= 2) {
      return `${parti[0][0]}${parti[1][0]}`.toUpperCase()
    }
    if (parti.length === 1 && parti[0].length >= 2) {
      return parti[0].substring(0, 2).toUpperCase()
    }
    if (parti.length === 1 && parti[0].length === 1) {
      return parti[0].toUpperCase()
    }
  }
  return 'CL'
}

// Formatare etichetă nume utilizator în funcție de rol
function obtineEtichetaUtilizator(user) {
  if (!user) return ''
  const numeText = String(user.nume || user.nume_complet || 'Utilizator').trim()
  if (user.rol === 'operator') {
    return `${numeText} - operator`
  }
  if (user.rol === 'admin') {
    return `${numeText} - admin`
  }
  return numeText
}

export default function Navbar({ utilizatorCurent, onLogout }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [numarArticoleCos, setNumarArticoleCos] = useState(0)

  // Ascultă actualizările coșului din localStorage
  useEffect(() => {
    const actualizeazaContor = () => {
      setNumarArticoleCos(numarProduseCos())
    }

    actualizeazaContor()

    window.addEventListener(NUME_EVENIMENT_COS, actualizeazaContor)
    window.addEventListener('storage', actualizeazaContor)

    return () => {
      window.removeEventListener(NUME_EVENIMENT_COS, actualizeazaContor)
      window.removeEventListener('storage', actualizeazaContor)
    }
  }, [])

  const handleLogout = () => {
    // La ieșire, golim și coșul pentru o sesiune curată
    golesteCos()
    logoutUtilizator()
    if (onLogout) onLogout()
    navigate('/login')
  }

  const esteStaff = utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin')
  const initialeleReale = obtineInitiale(utilizatorCurent)
  const etichetaNume = obtineEtichetaUtilizator(utilizatorCurent)

  return (
    <header style={styles.header}>
      <div style={styles.navContainer}>
        {/* Logo RentCam */}
        <Link to="/" style={styles.logoLink}>
          <div style={styles.logoPill}>RC</div>
          <div>
            <div style={styles.logoText}>
              Rent<span style={styles.logoAccent}>Cam</span>
            </div>
            <div style={styles.logoSubtitle}>PRO RENTAL STUDIO</div>
          </div>
        </Link>

        {/* Linkuri de navigare */}
        <nav style={styles.navLinks}>
          <Link to="/" style={styles.navLink}>
            Catalog
          </Link>

          {/* Link public mereu vizibil pentru toți vizitatorii */}
          <Link to="/help" style={styles.navLink}>
            Ghid Închiriere & FAQ
          </Link>

          {/* Link Panou Ghișeu (operator) sau Panou Admin (admin) */}
          {utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin') && (
            <Link
              to="/operator"
              style={{
                ...styles.operatorNavLink,
                ...(location.pathname.startsWith('/operator') ? styles.operatorNavLinkActive : {})
              }}
            >
              <span style={styles.operatorIcon}>📋</span>
              <span>Panou Ghișeu</span>
            </Link>
          )}

          {utilizatorCurent && utilizatorCurent.rol === 'admin' && (
            <Link
              to="/admin"
              style={{
                ...styles.operatorNavLink,
                ...(location.pathname.startsWith('/admin') ? styles.operatorNavLinkActive : {})
              }}
            >
              <span style={styles.operatorIcon}>⚙️</span>
              <span>Panou Admin</span>
            </Link>
          )}

          {/* Vizibile DOAR pentru client logat (eliminat complet pentru operator și admin) */}
          {utilizatorCurent && !esteStaff && (
            <>
              <Link to="/rezervarile-mele" style={styles.navLink}>
                Rezervările mele
              </Link>

              {/* Buton Coș cu contor dinamic */}
              <Link to="/cos" style={styles.cartButton}>
                <span style={styles.cartIcon}>🛒</span>
                <span style={styles.cartLabel}>Coș</span>
                {numarArticoleCos > 0 && (
                  <span style={styles.cartBadge}>{numarArticoleCos}</span>
                )}
              </Link>
            </>
          )}

          {utilizatorCurent ? (
            <div style={styles.userSection}>
              <div style={styles.userBadge}>
                <span style={styles.userAvatar}>
                  {initialeleReale}
                </span>
                <span style={styles.userName}>
                  {etichetaNume}
                </span>
                {utilizatorCurent.companie && !esteStaff && (
                  <span style={styles.companyTag}>
                    • {utilizatorCurent.companie}
                  </span>
                )}
              </div>
              <button onClick={handleLogout} style={styles.logoutBtn}>
                Ieșire
              </button>
            </div>
          ) : (
            <Link to="/login" style={styles.loginBtn}>
              Autentificare
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}

const styles = {
  header: {
    backgroundColor: '#FFFFFF',
    borderBottom: '1.5px solid var(--color-border)',
    position: 'sticky',
    top: 0,
    zIndex: 50,
    boxShadow: 'var(--shadow-sm)'
  },
  navContainer: {
    maxWidth: '1200px',
    margin: '0 auto',
    padding: '14px 24px',
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '20px'
  },
  logoLink: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    textDecoration: 'none'
  },
  logoPill: {
    width: '40px',
    height: '40px',
    borderRadius: '10px',
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: '18px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(225, 29, 72, 0.25)'
  },
  logoText: {
    fontSize: '20px',
    fontWeight: '900',
    color: 'var(--color-text)',
    letterSpacing: '-0.5px',
    lineHeight: 1.1
  },
  logoAccent: {
    color: 'var(--color-primary)'
  },
  logoSubtitle: {
    fontSize: '10px',
    fontWeight: '800',
    color: 'var(--color-accent-orange)',
    letterSpacing: '1px'
  },
  navLinks: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '16px'
  },
  navLink: {
    textDecoration: 'none',
    fontSize: '14px',
    fontWeight: '700',
    color: 'var(--color-text-muted)',
    padding: '8px 12px',
    borderRadius: 'var(--radius-sm)',
    transition: 'all var(--motion-fast)'
  },
  operatorNavLink: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    textDecoration: 'none',
    fontSize: '13px',
    fontWeight: '800',
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    border: '1.5px solid #FECACA',
    padding: '6px 12px',
    borderRadius: 'var(--radius-full)',
    transition: 'all var(--motion-fast)'
  },
  operatorNavLinkActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#F87171',
    boxShadow: '0 0 0 1px #F87171, 0 2px 4px rgba(225, 29, 72, 0.15)'
  },
  operatorIcon: {
    fontSize: '14px'
  },
  cartButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    textDecoration: 'none',
    background: '#FFF7ED',
    border: '1.5px solid #FDBA74',
    padding: '7px 14px',
    borderRadius: 'var(--radius-full)',
    color: 'var(--color-text)',
    fontWeight: '800',
    fontSize: '13px',
    transition: 'all var(--motion-fast)'
  },
  cartIcon: {
    fontSize: '15px'
  },
  cartLabel: {
    color: 'var(--color-text)'
  },
  cartBadge: {
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    fontSize: '11px',
    fontWeight: '900',
    padding: '2px 7px',
    borderRadius: 'var(--radius-full)',
    minWidth: '18px',
    textAlign: 'center',
    boxShadow: '0 2px 6px rgba(225, 29, 72, 0.3)'
  },
  userSection: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  userBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: '#FFF7ED',
    border: '1.5px solid #FDBA74',
    padding: '6px 14px',
    borderRadius: 'var(--radius-full)'
  },
  userAvatar: {
    width: '24px',
    height: '24px',
    borderRadius: '50%',
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    fontSize: '11px',
    fontWeight: '800',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  userName: {
    fontSize: '13px',
    fontWeight: '800',
    color: 'var(--color-text)'
  },
  companyTag: {
    fontSize: '12px',
    fontWeight: '600',
    color: 'var(--color-text-muted)'
  },
  logoutBtn: {
    padding: '7px 14px',
    fontSize: '13px'
  },
  loginBtn: {
    textDecoration: 'none',
    background: 'var(--color-primary-gradient)',
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: '14px',
    padding: '9px 18px',
    borderRadius: 'var(--radius-md)',
    boxShadow: '0 4px 12px rgba(225, 29, 72, 0.25)',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center'
  }
}

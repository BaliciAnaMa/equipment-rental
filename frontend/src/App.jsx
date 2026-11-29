import React, { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import CatalogPage from './pages/CatalogPage'
import EquipmentDetailPage from './pages/EquipmentDetailPage'
import CartPage from './pages/CartPage'
import MyBookingsPage from './pages/MyBookingsPage'
import HelpPage from './pages/HelpPage'
import LoginPage from './pages/LoginPage'
import OperatorDashboardPage from './pages/OperatorDashboardPage'
import OperatorPredareReturPage from './pages/OperatorPredareReturPage'
import OperatorStocuriPage from './pages/OperatorStocuriPage'
import { obtineUtilizatorCurent } from './data/utilizatoriDemo'
import './styles/theme.css'

export default function App() {
  const [utilizatorCurent, setUtilizatorCurent] = useState(null)

  // Sincronizare stare utilizator la inițializare
  useEffect(() => {
    const utilizator = obtineUtilizatorCurent()
    if (utilizator) {
      setUtilizatorCurent(utilizator)
    }
  }, [])

  const handleLoginSuccess = (utilizator) => {
    setUtilizatorCurent(utilizator)
  }

  const handleLogout = () => {
    setUtilizatorCurent(null)
  }

  return (
    <div className="app-container">
      <Navbar utilizatorCurent={utilizatorCurent} onLogout={handleLogout} />

      <main className="main-content">
        <Routes>
          {/* Pagina principală — Catalogul interactiv de echipamente */}
          <Route
            path="/"
            element={<CatalogPage utilizatorCurent={utilizatorCurent} />}
          />

          {/* Pagina de Detalii Echipament */}
          <Route
            path="/equipment/:id"
            element={<EquipmentDetailPage utilizatorCurent={utilizatorCurent} />}
          />

          {/* Pagina Ghid Închiriere & FAQ (Publică pentru toți vizitatorii) */}
          <Route path="/help" element={<HelpPage />} />

          {/* Pagina Coș Rezervare (accesibilă doar clientului logat) */}
          <Route
            path="/cos"
            element={<CartPage utilizatorCurent={utilizatorCurent} />}
          />

          {/* Pagina Rezervările mele (accesibilă doar clientului logat) */}
          <Route
            path="/rezervarile-mele"
            element={<MyBookingsPage utilizatorCurent={utilizatorCurent} />}
          />

          {/* Pagina Operator Ghișeu (Protejată: doar rol operator sau admin) */}
          <Route
            path="/operator"
            element={
              utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin') ? (
                <OperatorDashboardPage utilizatorCurent={utilizatorCurent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* Pagina Operator Predare & Retur la Ghișeu (Protejată: doar rol operator sau admin) */}
          <Route
            path="/operator/predare-retur"
            element={
              utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin') ? (
                <OperatorPredareReturPage utilizatorCurent={utilizatorCurent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* Pagina Operator Gestiune Stocuri & Serii (Protejată: doar rol operator sau admin) */}
          <Route
            path="/operator/stocuri"
            element={
              utilizatorCurent && (utilizatorCurent.rol === 'operator' || utilizatorCurent.rol === 'admin') ? (
                <OperatorStocuriPage utilizatorCurent={utilizatorCurent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* Pagina Administrator (Protejată: doar rol admin) */}
          <Route
            path="/admin"
            element={
              utilizatorCurent && utilizatorCurent.rol === 'admin' ? (
                <div style={{ maxWidth: '1200px', margin: '40px auto', padding: '0 24px' }}>
                  <div style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '16px',
                    border: '1.5px solid #CBD5E1',
                    padding: '32px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                      <span style={{ fontSize: '32px' }}>⚙️</span>
                      <div>
                        <h1 style={{ fontSize: '24px', fontWeight: '900', color: '#0F172A', margin: 0 }}>
                          Panou de Administrare RentCam
                        </h1>
                        <p style={{ fontSize: '13px', color: '#64748B', margin: '4px 0 0' }}>
                          Autentificat ca Administrator: <strong>{utilizatorCurent.nume || utilizatorCurent.nume_complet}</strong> ({utilizatorCurent.email})
                        </p>
                      </div>
                    </div>
                    <div style={{
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      borderRadius: '12px',
                      padding: '20px',
                      marginBottom: '20px'
                    }}>
                      <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#1E293B', marginBottom: '8px' }}>
                        Acces rapid operațiuni & configurare:
                      </h3>
                      <p style={{ fontSize: '13px', color: '#64748B', lineHeight: 1.5, margin: '0 0 16px' }}>
                        Ca administrator ai acces complet la gestiunea ghișeului, validarea rezervărilor, gestiunea stocurilor și rapoarte.
                      </p>
                      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                        <a
                          href="/operator"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            backgroundColor: '#E11D48',
                            color: '#FFFFFF',
                            padding: '10px 18px',
                            borderRadius: '8px',
                            fontWeight: '700',
                            fontSize: '13px',
                            textDecoration: 'none'
                          }}
                        >
                          📋 Panou Ghișeu & Validare
                        </a>
                        <a
                          href="/operator/stocuri"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            backgroundColor: '#D97706',
                            color: '#FFFFFF',
                            padding: '10px 18px',
                            borderRadius: '8px',
                            fontWeight: '700',
                            fontSize: '13px',
                            textDecoration: 'none'
                          }}
                        >
                          📦 Gestiune Stocuri & Serii
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          {/* Pagina de Autentificare */}
          <Route
            path="/login"
            element={<LoginPage onLoginSuccess={handleLoginSuccess} />}
          />
        </Routes>
      </main>
    </div>
  )
}

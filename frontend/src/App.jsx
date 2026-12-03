import React, { useState, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import CatalogPage from './pages/CatalogPage'
import EquipmentDetailPage from './pages/EquipmentDetailPage'
import CartPage from './pages/CartPage'
import MyBookingsPage from './pages/MyBookingsPage'
import HelpPage from './pages/HelpPage'
import LoginPage from './pages/LoginPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import OperatorDashboardPage from './pages/OperatorDashboardPage'
import OperatorPredareReturPage from './pages/OperatorPredareReturPage'
import OperatorStocuriPage from './pages/OperatorStocuriPage'
import AdminCatalogPage from './pages/AdminCatalogPage'
import AdminUtilizatoriPage from './pages/AdminUtilizatoriPage'
import AdminRapoartePage from './pages/AdminRapoartePage'
import { obtineUtilizatorCurent } from './data/utilizatoriDemo'
import './styles/theme.css'

export default function App() {
  const [utilizatorCurent, setUtilizatorCurent] = useState(() => obtineUtilizatorCurent())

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

          {/* Paginile de Administrator (Protejate strict: doar rol admin) */}
          <Route
            path="/admin"
            element={
              utilizatorCurent && utilizatorCurent.rol === 'admin' ? (
                <AdminCatalogPage utilizatorCurent={utilizatorCurent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          <Route
            path="/admin/utilizatori"
            element={
              utilizatorCurent && utilizatorCurent.rol === 'admin' ? (
                <AdminUtilizatoriPage utilizatorCurent={utilizatorCurent} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />

          <Route
            path="/admin/rapoarte"
            element={
              utilizatorCurent && utilizatorCurent.rol === 'admin' ? (
                <AdminRapoartePage utilizatorCurent={utilizatorCurent} />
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

          {/* Pagina de Resetare Parolă */}
          <Route
            path="/reset-password"
            element={<ResetPasswordPage />}
          />
        </Routes>
      </main>
    </div>
  )
}

import { Link, Route, Routes } from 'react-router-dom'
import { CircleAlert, Database, KeyRound } from 'lucide-react'
import { isSupabaseConfigured } from './lib/supabase'
import {
  CartPage,
  FiltersPage,
  HomePage,
  OrdersListPage,
  ProductDetailPage,
  ProductListPage,
  ScanPage,
  SearchPage,
  TrackingPage,
  WelcomePage,
} from './features/client/ClientPages'
import {
  AdminLoginPage,
  AdminLayout,
  AdminSettingsPage,
  AdminDashboardPage,
  AdminMenuPage,
  AdminLocationsPage,
  AdminOrdersPage,
  AdminAccountPage,
} from './features/admin/AdminPages'
import './App.css'

function ConfigurationRequired() {
  return (
    <main className="setup-page">
      <section className="setup-card">
        <div className="setup-mark"><Database size={24} /></div>
        <p className="eyebrow">Initialisation de l’application</p>
        <h1>Y02 Configuration requise</h1>
        <p>Connectez le frontend à votre projet Supabase avant d’utiliser l’application.</p>
        <div className="setup-notice"><CircleAlert size={20} /><span>L’URL et la clé publique Supabase ne sont pas configurées.</span></div>
        <ol className="setup-steps">
          <li><KeyRound size={18} /><span><strong>Ajouter les clés publiques</strong><small>Renseigner le fichier .env</small></span></li>
          <li><Database size={18} /><span><strong>Exécuter la migration</strong><small>Importer 001_reset_and_rebuild.sql</small></span></li>
        </ol>
        <p className="setup-footnote">Ne jamais placer la clé service_role dans le frontend.</p>
      </section>
    </main>
  )
}

export default function App() {
  if (!isSupabaseConfigured) return <ConfigurationRequired />

  return (
    <Routes>
      <Route path="/" element={<WelcomePage />} />
      <Route path="/e/:token" element={<WelcomePage />} />
      <Route path="/accueil" element={<HomePage />} />
      <Route path="/accueil/:token" element={<HomePage />} />
      <Route path="/categories" element={<ProductListPage />} />
      <Route path="/categorie/:id" element={<ProductListPage />} />
      <Route path="/populaires" element={<ProductListPage />} />
      <Route path="/nouveautes" element={<ProductListPage />} />
      <Route path="/recherche" element={<SearchPage />} />
      <Route path="/filtres" element={<FiltersPage />} />
      <Route path="/produit/:id" element={<ProductDetailPage />} />
      <Route path="/panier" element={<CartPage />} />
      <Route path="/scan" element={<ScanPage />} />
      <Route path="/commandes" element={<OrdersListPage />} />
      <Route path="/mes-commandes" element={<OrdersListPage />} />
      <Route path="/suivi/:token" element={<TrackingPage />} />
      <Route path="/recu/:token" element={<TrackingPage />} />

      <Route path="/admin/connexion" element={<AdminLoginPage />} />
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="commandes" element={<AdminOrdersPage />} />
        <Route path="menu" element={<AdminMenuPage />} />
        <Route path="emplacements" element={<AdminLocationsPage />} />
        <Route path="apparence" element={<AdminSettingsPage />} />
        <Route path="compte" element={<AdminAccountPage />} />
      </Route>

      <Route path="*" element={
        <main className="route-placeholder">
          <h1>Cette page n’existe pas</h1>
          <Link className="primary-action" to="/">Retour</Link>
        </main>
      } />
    </Routes>
  )
}

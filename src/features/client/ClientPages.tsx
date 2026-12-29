import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowLeft, Check, ChevronRight, CircleAlert, Clock3,
  MapPin, Minus, Plus, Receipt, Search, ShoppingBag, Utensils,
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import jsQR from 'jsqr'
import { formatDate, formatFcfa } from '../../lib/format'
import { getMediaUrl, requireSupabase } from '../../lib/supabase'
import { resolveThemeColor } from '../../lib/theme'
import { useCart, type Product, type SelectedOption } from '../../store/cart'
import type { CommandStatus, Database, Json } from '../../types/database'

type Establishment = Database['public']['Tables']['etablissement']['Row']
type Receipt = {
  commande_id: string
  numero: number
  statut: CommandStatus
  created_at: string
  client_nom: string
  client_prenom: string
  remarques: string
  total: number
  emplacement_nom: string
  categorie_lieu: 'table' | 'chambre'
  details: Json
  etablissement: Json
}

function useEstablishment() {
  const queryClient = useQueryClient()
  useEffect(() => {
    const client = requireSupabase()
    const channel = client.channel('etablissement-public-live').on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'etablissement' },
      () => { void queryClient.invalidateQueries({ queryKey: ['etablissement'] }) },
    ).subscribe()
    return () => { void client.removeChannel(channel) }
  }, [queryClient])
  return useQuery({
    queryKey: ['etablissement'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('etablissement').select('*').eq('id', true).single()
      if (error) throw error
      return data
    },
  })
}

function applyTheme(establishment: Establishment) {
  const root = document.documentElement
  const primary = resolveThemeColor(establishment.couleur_principale, 'primary')
  const accent = resolveThemeColor(establishment.couleur_accent, 'accent')
  root.style.setProperty('--forest', primary)
  root.style.setProperty('--amber', accent)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', primary)
}

function Loading({ message = 'Chargement…' }: { message?: string }) {
  return <main className="loading-screen" aria-live="polite">{message}</main>
}

function PageError({ message }: { message: string }) {
  return <div className="error-box" role="alert"><CircleAlert size={18} />{message}</div>
}

export function WelcomePage() {
  const { token } = useParams()
  const navigate = useNavigate()
  const { data: establishment, isPending, error } = useEstablishment()

  useEffect(() => {
    if (!establishment) return
    applyTheme(establishment)
    const destination = token ? `/accueil/${token}` : '/accueil'
    if (sessionStorage.getItem('welcome-shown') || !establishment.message_bienvenue) {
      navigate(destination, { replace: true })
      return
    }
    const timer = window.setTimeout(() => {
      sessionStorage.setItem('welcome-shown', 'true')
      navigate(destination, { replace: true })
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [establishment, navigate, token])

  if (isPending) return <Loading />
  if (error || !establishment) return <RequiredDatabase detail={error?.message} />
  const background = getMediaUrl(establishment.fond_accueil_url)
  return (
    <main className="welcome-screen">
      {background && <img className="welcome-background-image" src={background} alt="" />}
      <motion.div className="welcome-content" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
        {getMediaUrl(establishment.logo_url) && <img className="welcome-logo" src={getMediaUrl(establishment.logo_url) ?? ''} alt={establishment.nom} />}
        <p className="welcome-kicker">{establishment.nom}</p>
        <h1>{establishment.message_bienvenue}</h1>
        {establishment.sous_titre_bienvenue && <p>{establishment.sous_titre_bienvenue}</p>}
      </motion.div>
      <div className="welcome-progress"><span /></div>
    </main>
  )
}

function RequiredDatabase({ detail }: { detail?: string }) {
  return (
    <main className="setup-page">
      <section className="setup-card">
        <div className="setup-mark"><CircleAlert size={25} /></div>
        <p className="eyebrow">Configuration Supabase</p>
        <h1>Y02 Configuration requise</h1>
        <p>Le schéma Supabase ne correspond pas à cette version de l’application. Vérifiez la connexion puis exécutez la migration complète.</p>
        <div className="setup-notice">Exécutez <code>supabase/migrations/001_reset_and_rebuild.sql</code> dans Supabase SQL Editor.</div>
        {detail && <p className="setup-error-detail">Détail Supabase : {detail}</p>}
        <p className="setup-footnote">La migration supprime les anciennes données applicatives. Faites une sauvegarde avant de l’exécuter.</p>
      </section>
    </main>
  )
}

function getLocationFromQr(token: string) {
  return requireSupabase().rpc('get_emplacement_par_token', { p_token: token }).then(({ data, error }) => {
    if (error) throw error
    const location = data?.[0]
    if (!location) throw new Error('Ce QR code ne correspond à aucun emplacement actif.')
    return location
  })
}

export function HomePage() {
  const { token } = useParams()
  const navigate = useNavigate()
  const { data: establishment, isPending, error } = useEstablishment()
  const { data: categories = [], isPending: categoriesPending, error: categoriesError } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('categories').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  const { data: products = [], isPending: productsPending, error: productsError } = useQuery({
    queryKey: ['produits'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('produits').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  const [search, setSearch] = useState('')
  const lines = useCart((state) => state.lines)
  const locationLabel = useCart((state) => state.emplacementLabel)
  const setEmplacement = useCart((state) => state.setEmplacement)

  useEffect(() => {
    if (!token) return
    let active = true
    void Promise.resolve(getLocationFromQr(token)).then((location) => {
      if (active) setEmplacement(location.id, `${location.categorie_lieu === 'table' ? 'Table' : 'Chambre'} ${location.nom}`, token)
    }, (caught: unknown) => {
      if (active) window.alert(caught instanceof Error ? caught.message : 'QR code invalide.')
    })
    return () => { active = false }
  }, [setEmplacement, token])

  useEffect(() => { if (establishment) applyTheme(establishment) }, [establishment])
  if (isPending) return <Loading />
  if (error || !establishment) return <RequiredDatabase detail={error?.message} />
  if (categoriesPending || productsPending) return <Loading />
  if (categoriesError) return <main className="client-main"><PageError message={categoriesError.message} /></main>
  if (productsError) return <main className="client-main"><PageError message={productsError.message} /></main>
  const visibleProducts = products.filter((product) => !product.suspendu).slice(0, 8)
  const hero = getMediaUrl(establishment.fond_accueil_url)
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = search.trim()
    if (query) navigate(`/recherche?q=${encodeURIComponent(query)}`)
  }
  const logo = getMediaUrl(establishment.logo_url)
  return (
    <div className="client-page">
      <header className="client-header">
        {logo && <Link to="/accueil" className="establishment-brand">
          <img src={logo} alt={establishment.nom ? `Logo ${establishment.nom}` : 'Logo de l’établissement'} />
        </Link>}
      </header>
      <main className="client-main home-main">
        <section className={`home-hero${hero ? ' has-image' : ''}`}>
          {hero && <img className="home-restaurant-image" src={hero} alt={`Restaurant ${establishment.nom}`} />}
          <button type="button" className="location-pill home-location-pill" onClick={() => !locationLabel && navigate('/scan')}>
            <MapPin size={18} /><span>{locationLabel || 'Scanner le QR'}</span><ChevronRight size={18} />
          </button>
          <div className="home-hero-copy">
            <h1>{establishment.message_bienvenue || 'Que souhaitez-vous commander ?'}</h1>
            {establishment.sous_titre_bienvenue && <span>{establishment.sous_titre_bienvenue}</span>}
          </div>
        </section>
        <form className="product-search" role="search" onSubmit={submitSearch}>
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            aria-label="Nom du produit"
            maxLength={80}
            placeholder="Qu’est-ce qui vous ferait plaisir ?"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="submit" disabled={!search.trim()}><Search size={17} /><span>Rechercher</span></button>
        </form>
        {!establishment.commandes_ouvertes && <p className="closed-message">Les commandes sont momentanément fermées.</p>}
        <section className="menu-section" id="carte">
          {categories.length > 0 && <div className="category-shortcuts">
            {categories.map((category) => <Link className="category-chip" to={`/categorie/${category.id}`} key={category.id}>{category.nom}</Link>)}
          </div>}
          <div className="section-title products-title">
            <div><span className="section-kicker">LA CARTE</span><h2>À découvrir</h2></div>
            <Link to="/categories">Tout voir <ChevronRight size={16} /></Link>
          </div>
          {visibleProducts.length
            ? <ProductGrid products={visibleProducts} />
            : <div className="empty-menu-panel"><span><Utensils size={22} /></span><strong>La carte se prépare</strong><p>Revenez bientôt découvrir nos plats et boissons.</p></div>}
        </section>
      </main>
      <BottomNav quantity={lines.reduce((sum, line) => sum + line.quantity, 0)} />
    </div>
  )
}

function ProductGrid({ products }: { products: Product[] }) {
  const add = useCart((state) => state.add)
  const lines = useCart((state) => state.lines)
  const navigate = useNavigate()
  const { data: optionGroups = [] } = useQuery({
    queryKey: ['groupes-options-publics'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('groupes_options').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  return (
    <motion.div className="product-grid" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
      {products.map((product) => {
        const quantity = lines.filter((line) => line.product.id === product.id).reduce((sum, line) => sum + line.quantity, 0)
        const photo = getMediaUrl(product.image_url)
        return <motion.article className="product-card" key={product.id} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }} whileTap={{ scale: 0.98 }}>
          <Link className="product-photo" to={`/produit/${product.id}`}>
            {photo ? <img src={photo} alt={product.nom} /> : <Utensils size={25} />}
            {product.stock === 0 && <span className="out-of-stock">Épuisé</span>}
          </Link>
          <div className="product-card-body">
            <Link className="product-name" to={`/produit/${product.id}`}>{product.nom}</Link>
            <span className="product-meta"><Clock3 size={12} /> {product.temps_prep} min</span>
            <div className="product-card-footer"><strong className="price-pill">{formatFcfa(product.prix)}</strong>
              <button className="round-add" disabled={product.stock === 0} onClick={() => {
                if (optionGroups.some((group) => group.produit_id === product.id && group.choix_min > 0)) navigate(`/produit/${product.id}`)
                else add(product)
              }} aria-label={`Ajouter ${product.nom}`}>
                {quantity ? quantity : <Plus size={19} />}
              </button>
            </div>
          </div>
        </motion.article>
      })}
    </motion.div>
  )
}

function BottomNav({ quantity }: { quantity: number }) {
  const { pathname } = useLocation()
  const menuActive = pathname.startsWith('/accueil')
    || pathname === '/categories'
    || pathname.startsWith('/categorie/')
    || pathname.startsWith('/produit/')
    || pathname === '/recherche'
    || pathname === '/filtres'
  const receiptsActive = pathname === '/mes-commandes'
    || pathname === '/commandes'
    || pathname.startsWith('/recu/')
    || pathname.startsWith('/suivi/')
  const cartActive = pathname === '/panier'
  return <nav className="bottom-nav">
    <Link className={menuActive ? 'active' : undefined} aria-current={menuActive ? 'page' : undefined} to="/accueil"><Utensils size={24} strokeWidth={2} /><span>Carte</span></Link>
    <Link className={receiptsActive ? 'active' : undefined} aria-current={receiptsActive ? 'page' : undefined} to="/mes-commandes"><Receipt size={24} strokeWidth={2} /><span>Mes reçus</span></Link>
    <Link className={`nav-cart${cartActive ? ' active' : ''}`} aria-current={cartActive ? 'page' : undefined} to="/panier"><ShoppingBag size={24} strokeWidth={2} /><span>Panier{quantity > 0 ? ` · ${quantity}` : ''}</span></Link>
  </nav>
}

export function ProductListPage() {
  const { id } = useParams()
  const quantity = useCart((state) => state.lines.reduce((sum, line) => sum + line.quantity, 0))
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('categories').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  const { data: products = [], isPending, error } = useQuery({
    queryKey: ['produits'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('produits').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  if (isPending) return <Loading />
  if (error) return <PageError message={error.message} />
  const selected = categories.find((category) => category.id === id)
  const filtered = products.filter((product) => !product.suspendu && (!id || product.categorie_id === id))
  return <div className="client-page">
    <header className="subpage-header"><Link to="/accueil" aria-label="Retour"><ArrowLeft /></Link><h1>{selected?.nom ?? 'Toutes les catégories'}</h1><span /></header>
    <main className="client-main">
      {!id && <div className="category-grid">{categories.map((category) => <Link to={`/categorie/${category.id}`} key={category.id} className="category-card">
        {getMediaUrl(category.image_url) ? <img src={getMediaUrl(category.image_url) ?? ''} alt="" /> : <Utensils />}
        <strong>{category.nom}</strong>
      </Link>)}</div>}
      <ProductGrid products={filtered} />
    </main>
    <BottomNav quantity={quantity} />
  </div>
}

function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim()
}

function editDistance(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let row = 1; row <= left.length; row++) {
    let diagonal = previous[0]
    previous[0] = row
    for (let column = 1; column <= right.length; column++) {
      const above = previous[column]
      previous[column] = Math.min(
        previous[column] + 1,
        previous[column - 1] + 1,
        diagonal + (left[row - 1] === right[column - 1] ? 0 : 1),
      )
      diagonal = above
    }
  }
  return previous[right.length]
}

function findSimilarProducts(products: Product[], query: string) {
  const queryWords = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  const ranked = products.map((product) => {
    const productWords = normalizeSearchText(product.nom).split(/\s+/)
    const score = queryWords.reduce((total, queryWord) => {
      const closest = Math.max(...productWords.map((productWord) => {
        const length = Math.max(queryWord.length, productWord.length)
        return length ? 1 - editDistance(queryWord, productWord) / length : 0
      }))
      return total + closest
    }, 0) / queryWords.length
    return { product, score }
  }).sort((left, right) => right.score - left.score || left.product.ordre - right.product.ordre)
  const similar = ranked.filter(({ score }) => score >= 0.4).slice(0, 4)
  return similar.length
    ? { products: similar.map(({ product }) => product), isSimilar: true }
    : { products: ranked.slice(0, 4).map(({ product }) => product), isSimilar: false }
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const submittedQuery = searchParams.get('q')?.trim().slice(0, 80) ?? ''
  const [query, setQuery] = useState(submittedQuery)
  const quantity = useCart((state) => state.lines.reduce((sum, line) => sum + line.quantity, 0))
  const { data: products = [], isPending, error } = useQuery({
    queryKey: ['produits'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('produits').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })

  useEffect(() => { setQuery(submittedQuery) }, [submittedQuery])

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = query.trim()
    if (value) setSearchParams({ q: value })
  }

  const availableProducts = products.filter((product) => !product.suspendu && product.stock !== 0)
  const normalizedQuery = normalizeSearchText(submittedQuery)
  const queryWords = normalizedQuery.split(/\s+/).filter(Boolean)
  const results = queryWords.length
    ? availableProducts.filter((product) => {
      const name = normalizeSearchText(product.nom)
      return queryWords.every((word) => name.includes(word))
    })
    : []
  const suggestions = !results.length && normalizedQuery
    ? findSimilarProducts(availableProducts, submittedQuery)
    : { products: [], isSimilar: false }

  return <div className="client-page">
    <header className="subpage-header">
      <Link to="/accueil" aria-label="Retour à l’accueil"><ArrowLeft /></Link>
      <h1>Rechercher</h1>
      <span />
    </header>
    <main className="client-main search-page">
      <form className="product-search" role="search" onSubmit={submitSearch}>
        <Search size={19} aria-hidden="true" />
        <input
          type="search"
          aria-label="Nom du produit"
          maxLength={80}
          placeholder="Saisissez un nom de produit"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" disabled={!query.trim()}><Search size={17} /><span>Rechercher</span></button>
      </form>
      {isPending ? <Loading /> : error ? <PageError message={error.message} /> : !normalizedQuery ? (
        <p className="search-hint">Entrez le nom d’un plat ou d’une boisson pour lancer la recherche.</p>
      ) : results.length ? (
        <section className="search-results" aria-live="polite">
          <div className="section-title">
            <div><span className="section-kicker">RÉSULTATS</span><h2>{results.length} produit{results.length > 1 ? 's' : ''} trouvé{results.length > 1 ? 's' : ''}</h2></div>
          </div>
          <ProductGrid products={results} />
        </section>
      ) : (
        <section className="search-empty" aria-live="polite">
          <h2>Produit non disponible</h2>
          <p>Nous n’avons pas trouvé « {submittedQuery} » dans la carte.</p>
          {suggestions.products.length > 0 && <>
            <h3>{suggestions.isSimilar ? 'Suggestions similaires' : 'Autres produits de la carte'}</h3>
            <ProductGrid products={suggestions.products} />
          </>}
        </section>
      )}
    </main>
    <BottomNav quantity={quantity} />
  </div>
}

export function FiltersPage() {
  return <ProductListPage />
}

export function ProductDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')
  const [selection, setSelection] = useState<Record<string, string[]>>({})
  const add = useCart((state) => state.add)
  const { data: product, isPending, error } = useQuery({
    queryKey: ['produit', id],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('produits').select('*').eq('id', id ?? '').single()
      if (error) throw error
      return data
    },
  })
  const { data: groups = [], isPending: optionsPending, error: optionsError } = useQuery({
    queryKey: ['options-produit', id],
    queryFn: async () => {
      const { data: optionGroups, error: groupError } = await requireSupabase()
        .from('groupes_options').select('*').eq('produit_id', id ?? '').order('ordre')
      if (groupError) throw groupError
      if (!optionGroups.length) return optionGroups.map((group) => ({ ...group, options: [] as Database['public']['Tables']['options_produits']['Row'][] }))
      const { data: options, error: optionsError } = await requireSupabase()
        .from('options_produits').select('*').in('groupe_id', optionGroups.map((group) => group.id)).order('ordre')
      if (optionsError) throw optionsError
      return optionGroups.map((group) => ({ ...group, options: options.filter((option) => option.groupe_id === group.id) }))
    },
  })
  if (isPending) return <Loading />
  if (error || !product) return <PageError message={error?.message ?? 'Produit introuvable.'} />
  if (optionsPending) return <Loading message="Chargement des options…" />
  if (optionsError) return <PageError message={optionsError.message} />
  const photo = getMediaUrl(product.image_url)
  const selectedOptions: SelectedOption[] = groups.flatMap((group) =>
    group.options.filter((option) => selection[group.id]?.includes(option.id)).map((option) => ({
      optionId: option.id,
      groupeId: group.id,
      nomGroupe: group.nom,
      nom: option.nom,
      supplement: option.supplement_prix,
    }))
  )
  const optionsValid = groups.every((group) => (selection[group.id]?.length ?? 0) >= group.choix_min)
  const unitPrice = product.prix + selectedOptions.reduce((sum, option) => sum + option.supplement, 0)
  function toggleOption(groupId: string, optionId: string, maximum: number) {
    setSelection((current) => {
      const selected = current[groupId] ?? []
      const updated = selected.includes(optionId)
        ? selected.filter((item) => item !== optionId)
        : maximum === 1 ? [optionId] : selected.length < maximum ? [...selected, optionId] : selected
      return { ...current, [groupId]: updated }
    })
  }
  return <div className="detail-page">
    <header className="detail-header"><button onClick={() => navigate(-1)} aria-label="Retour"><ArrowLeft /></button></header>
    {photo && <img className="detail-image" src={photo} alt={product.nom} />}
    <main className="detail-content"><p className="category-kicker">La Carte</p><h1>{product.nom}</h1><p className="detail-description">{product.description}</p><strong className="detail-price">{formatFcfa(unitPrice)}</strong>
      {groups.map((group) => <section className="option-section" key={group.id}>
        <div className="option-heading"><h2>{group.nom}</h2><span>{group.choix_min ? `Choisissez au moins ${group.choix_min}` : 'Facultatif'}</span></div>
        {group.options.map((option) => <label className="option-choice" key={option.id}>
          <input type={group.choix_max === 1 ? 'radio' : 'checkbox'} name={group.id} checked={selection[group.id]?.includes(option.id) ?? false} onChange={() => toggleOption(group.id, option.id, group.choix_max)} />
          <span>{option.nom}</span><strong>{option.supplement_prix ? `+ ${formatFcfa(option.supplement_prix)}` : 'Inclus'}</strong>
        </label>)}
      </section>)}
      <label className="line-note">Remarque facultative<textarea value={note} maxLength={120} onChange={(event) => setNote(event.target.value)} placeholder="Une précision pour votre commande" /></label>
    </main>
    <div className="fixed-product-action"><div className="cart-quantity"><button aria-label="Diminuer" onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={16} /></button><strong>{quantity}</strong><button aria-label="Augmenter" onClick={() => setQuantity(Math.min(50, quantity + 1))}><Plus size={16} /></button></div><button className="primary-action" disabled={!optionsValid || product.stock === 0} onClick={() => { for (let index = 0; index < quantity; index++) add(product, selectedOptions, note); navigate('/panier') }}>Ajouter · {formatFcfa(unitPrice * quantity)}</button></div>
  </div>
}

function capturePosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('La géolocalisation n’est pas disponible sur cet appareil.')); return }
    navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error('Autorisez la géolocalisation pour envoyer cette commande.')), { enableHighAccuracy: true, timeout: 12000 })
  })
}

function optionSummary(value: Json): string {
  if (!Array.isArray(value)) return ''
  return value.map((entry) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return ''
    const option = entry as Record<string, Json>
    return typeof option.nom === 'string' ? option.nom : ''
  }).filter(Boolean).join(', ')
}

export function CartPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const lines = useCart((state) => state.lines)
  const nom = useCart((state) => state.nom)
  const prenom = useCart((state) => state.prenom)
  const remarques = useCart((state) => state.remarques)
  const emplacementId = useCart((state) => state.emplacementId)
  const emplacementLabel = useCart((state) => state.emplacementLabel)
  const idempotenceKey = useCart((state) => state.idempotenceKey)
  const setClient = useCart((state) => state.setClient)
  const decrement = useCart((state) => state.decrement)
  const add = useCart((state) => state.add)
  const clear = useCart((state) => state.clear)
  const { data: establishment } = useEstablishment()
  const total = lines.reduce((sum, line) =>
    sum + (line.product.prix + line.options.reduce((subtotal, option) => subtotal + option.supplement, 0)) * line.quantity, 0)

  async function submit() {
    if (!emplacementId) { navigate('/scan'); return }
    if (!nom.trim() || !prenom.trim()) { setError('Saisissez votre nom et votre prénom.'); return }
    setSubmitting(true)
    setError('')
    try {
      let coords: { latitude: number; longitude: number } | undefined
      if (establishment?.gps_actif) {
        const position = await capturePosition()
        coords = { latitude: position.coords.latitude, longitude: position.coords.longitude }
      }
      const { data, error: rpcError } = await requireSupabase().rpc('creer_commande', {
        p_emplacement_id: emplacementId,
        p_client_nom: nom.trim(),
        p_client_prenom: prenom.trim(),
        p_remarques: remarques.trim(),
        p_articles: lines.map((line) => ({ produit_id: line.product.id, quantite: line.quantity, remarque_ligne: line.remarque, options: line.options.map((option) => ({ groupe_id: option.groupeId, option_id: option.optionId })) })),
        p_idempotence_key: idempotenceKey,
        ...(coords ?? {}),
      })
      if (rpcError) throw rpcError
      const receipt = data?.[0]
      if (!receipt) throw new Error('La commande n’a pas été enregistrée.')
      let tokens: string[] = []
      try {
        const saved: unknown = JSON.parse(localStorage.getItem('suivi-commandes') ?? '[]')
        tokens = Array.isArray(saved) ? saved.filter((value): value is string => typeof value === 'string') : []
      } catch { tokens = [] }
      try {
        localStorage.setItem('suivi-commandes', JSON.stringify([receipt.suivi_token, ...tokens.filter((value) => value !== receipt.suivi_token)].slice(0, 20)))
      } catch {
        window.alert('Commande enregistrée. Conservez le lien du reçu pour le retrouver.')
      }
      clear()
      navigate(`/recu/${receipt.suivi_token}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Impossible d’envoyer la commande.')
    } finally { setSubmitting(false) }
  }

  return <div className="client-page">
    <header className="subpage-header"><Link to="/accueil"><ArrowLeft /></Link><h1>Votre panier</h1><span /></header>
    <main className="client-main">
      {!lines.length ? <section className="empty-state"><ShoppingBag size={34} /><h2>Votre panier est vide</h2><Link className="primary-action" to="/accueil">Découvrir la carte</Link></section> : <>
        <div className="location-pill" onClick={() => !emplacementId && navigate('/scan')} role="button"><MapPin size={17} /><span>{emplacementLabel ?? 'Scanner le QR de votre emplacement'}</span><ChevronRight size={16} /></div>
        <div className="cart-items">{lines.map((line) => <article className="cart-line" key={line.product.id}>
          <div className="cart-line-info"><strong>{line.product.nom}</strong>{line.options.map((option) => <small key={option.optionId}>{option.nomGroupe} · {option.nom}</small>)}<span>{formatFcfa(line.product.prix + line.options.reduce((sum, option) => sum + option.supplement, 0))} × {line.quantity}</span><div className="cart-quantity"><button aria-label="Retirer" onClick={() => decrement(line.product.id, line.options)}><Minus size={13} /></button><span>{line.quantity}</span><button aria-label="Ajouter" onClick={() => add(line.product, line.options, line.remarque)}><Plus size={13} /></button></div></div>
        </article>)}</div>
        <section className="client-form"><h2>Vos coordonnées</h2><label>Nom<input required maxLength={80} value={nom} onChange={(event) => setClient(event.target.value, prenom, remarques)} /></label><label>Prénom<input required maxLength={80} value={prenom} onChange={(event) => setClient(nom, event.target.value, remarques)} /></label><label>Remarque<textarea maxLength={300} value={remarques} onChange={(event) => setClient(nom, prenom, event.target.value)} /></label></section>
        {error && <PageError message={error} />}
        <div className="cart-submit"><strong>Total · {formatFcfa(total)}</strong><button className="primary-action" disabled={submitting || !establishment?.commandes_ouvertes} onClick={() => void submit()}>{submitting ? 'Envoi…' : 'Envoyer la commande'}</button></div>
      </>}
    </main><BottomNav quantity={lines.reduce((sum, line) => sum + line.quantity, 0)} />
  </div>
}

export function ScanPage() {
  const navigate = useNavigate()
  const videoRef = useRef<HTMLVideoElement>(null)
  const setEmplacement = useCart((state) => state.setEmplacement)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    let animationFrame = 0
    let stream: MediaStream | null = null
    const video = videoRef.current
    if (!video || !navigator.mediaDevices?.getUserMedia) {
      setError('Caméra indisponible. Vous pouvez saisir le jeton du QR manuellement.')
      return
    }
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((camera) => {
      if (!active) { camera.getTracks().forEach((track) => track.stop()); return }
      stream = camera
      video.srcObject = camera
      void video.play()
      const scan = () => {
        if (!active || !context || !video.videoWidth || !video.videoHeight) {
          animationFrame = requestAnimationFrame(scan)
          return
        }
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        const frame = context.getImageData(0, 0, canvas.width, canvas.height)
        const decoded = jsQR(frame.data, frame.width, frame.height)
        if (decoded) {
          let scannedToken = decoded.data
          try { scannedToken = new URL(decoded.data, window.location.origin).pathname.split('/').filter(Boolean).pop() ?? decoded.data }
          catch { scannedToken = decoded.data }
          setValue(scannedToken)
          setError('')
          navigate(`/e/${encodeURIComponent(scannedToken)}`)
          return
        }
        animationFrame = requestAnimationFrame(scan)
      }
      animationFrame = requestAnimationFrame(scan)
    }).catch(() => {
      if (active) setError('Autorisez l’accès à la caméra ou saisissez le jeton du QR manuellement.')
    })
    return () => {
      active = false
      cancelAnimationFrame(animationFrame)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [navigate])
  async function resolve() {
    const token = value.trim().split('/').filter(Boolean).pop()
    if (!token) { setError('Saisissez le code du QR.'); return }
    try {
      const location = await getLocationFromQr(token)
      setEmplacement(location.id, `${location.categorie_lieu === 'table' ? 'Table' : 'Chambre'} ${location.nom}`, token)
      navigate('/accueil')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'QR code invalide.') }
  }
  return <main className="scan-page"><Link to="/accueil" className="scan-back" aria-label="Retour"><ArrowLeft /></Link><MapPin size={40} /><h1>Votre emplacement</h1><p>Scannez le QR code ou saisissez son adresse / jeton.</p><video ref={videoRef} className="scan-video" muted playsInline aria-label="Aperçu de la caméra pour scanner le QR code" /><input className="scan-token" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Jeton ou lien du QR" />{error && <PageError message={error} />}<button className="primary-action" onClick={() => void resolve()}>Continuer</button></main>
}

async function downloadReceipt(receipt: Receipt) {
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 1200
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Impossible de créer l’image du reçu.')
  const establishment = typeof receipt.etablissement === 'object' && receipt.etablissement && !Array.isArray(receipt.etablissement)
    ? receipt.etablissement as Record<string, Json> : {}
  const primary = resolveThemeColor(typeof establishment.couleur_principale === 'string' ? establishment.couleur_principale : null, 'primary')
  context.fillStyle = '#F7F7F7'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#FFFFFF'
  context.fillRect(70, 50, 760, 1100)
  context.fillStyle = primary
  context.textAlign = 'center'
  context.font = '800 44px "DM Sans", sans-serif'
  let headingY = 140
  const logoUrl = typeof establishment.logo_url === 'string' ? getMediaUrl(establishment.logo_url) : null
  if (logoUrl) {
    const logo = new Image()
    logo.crossOrigin = 'anonymous'
    logo.src = logoUrl
    await logo.decode()
    const scale = Math.min(140 / logo.width, 90 / logo.height)
    context.drawImage(logo, 450 - logo.width * scale / 2, 55, logo.width * scale, logo.height * scale)
    headingY = 185
  }
  context.fillText(String(establishment.nom ?? 'Établissement'), 450, headingY, 700)
  context.font = '700 30px "DM Sans", sans-serif'
  context.fillText('REÇU OFFICIEL', 450, headingY + 65)
  context.textAlign = 'left'
  context.font = '500 25px "DM Sans", sans-serif'
  context.fillStyle = '#171717'
  const lines = [
    `Commande #${String(receipt.numero).padStart(4, '0')}`,
    `${receipt.client_prenom} ${receipt.client_nom}`,
    `${receipt.categorie_lieu === 'table' ? 'Table' : 'Chambre'} ${receipt.emplacement_nom}`,
    formatDate(receipt.created_at),
  ]
  lines.forEach((line, index) => context.fillText(line, 120, headingY + 155 + index * 48))
  context.strokeStyle = '#E7E7E7'
  context.beginPath()
  context.moveTo(120, headingY + 360)
  context.lineTo(780, headingY + 360)
  context.stroke()
  const details = Array.isArray(receipt.details) ? receipt.details as Record<string, Json>[] : []
  context.font = '600 23px "DM Sans", sans-serif'
  details.slice(0, 9).forEach((detail, index) => {
    const y = headingY + 410 + index * 50
    const options = optionSummary(detail.options_choisies)
    context.fillText(`${detail.quantite} × ${detail.nom_produit}${options ? ` · ${options}` : ''}`, 120, y, 440)
    context.textAlign = 'right'
    context.fillText(formatFcfa(Number(detail.sous_total)).replace(' FCFA', ''), 780, y)
    context.textAlign = 'left'
  })
  context.fillStyle = primary
  context.font = '800 32px "DM Sans", sans-serif'
  context.fillText(`TOTAL  ${formatFcfa(receipt.total)}`, 120, 1080)
  const anchor = document.createElement('a')
  anchor.download = `recu-${receipt.numero}.png`
  anchor.href = canvas.toDataURL('image/png')
  anchor.click()
}

export function TrackingPage() {
  const { token } = useParams()
  const { data, isPending, error } = useQuery({
    queryKey: ['recu', token],
    queryFn: async () => {
      const { data, error } = await requireSupabase().rpc('suivre_commande', { p_suivi_token: token ?? '' })
      if (error) throw error
      return data?.[0] as Receipt | undefined
    },
    refetchInterval: 5000,
  })
  if (isPending) return <Loading />
  if (error || !data) return <main className="client-main"><PageError message={error?.message ?? 'Reçu introuvable.'} /></main>
  const details = Array.isArray(data.details) ? data.details as Record<string, Json>[] : []
  return <div className="client-page">
    <header className="subpage-header"><Link to="/mes-commandes"><ArrowLeft /></Link><h1>Mon reçu</h1><span /></header>
    <main className="client-main receipt-page">
      <div className={`status-badge ${data.statut}`}><Check size={18} />{data.statut === 'en_attente' ? 'En attente de validation par l’établissement…' : data.statut === 'validee' ? 'Commande validée' : 'Commande annulée'}</div>
      {data.statut === 'validee' && <article className="receipt-card">
        <p className="eyebrow">Reçu officiel · #{String(data.numero).padStart(4, '0')}</p><h2>{data.client_prenom} {data.client_nom}</h2><p>{data.categorie_lieu === 'table' ? 'Table' : 'Chambre'} {data.emplacement_nom} · {formatDate(data.created_at)}</p>
        <div className="receipt-lines">{details.map((line, index) => <div key={index}><span className="receipt-product-name">{String(line.quantite)} × {String(line.nom_produit)}{optionSummary(line.options_choisies) && <small>{optionSummary(line.options_choisies)}</small>}</span><strong>{formatFcfa(Number(line.sous_total))}</strong></div>)}</div>
        <div className="receipt-total"><strong>Total</strong><strong>{formatFcfa(data.total)}</strong></div>
        <button className="primary-action" onClick={() => void downloadReceipt(data).catch((caught: unknown) => window.alert(caught instanceof Error ? caught.message : 'Impossible de générer le reçu.'))}>Télécharger mon reçu (Image PNG)</button>
      </article>}
      {data.statut === 'en_attente' && <p className="waiting-copy">Votre demande est bien reçue. Le reçu officiel sera disponible dès validation par l’établissement.</p>}
    </main>
  </div>
}

export function OrdersListPage() {
  const tokens = useMemo(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem('suivi-commandes') ?? '[]')
      return Array.isArray(value) ? value.filter((token): token is string => typeof token === 'string') : []
    } catch { return [] }
  }, [])
  return <div className="client-page"><header className="subpage-header"><Link to="/accueil"><ArrowLeft /></Link><h1>Mes reçus</h1><span /></header><main className="client-main">
    {!tokens.length ? <section className="empty-state"><ShoppingBag /><h2>Aucun reçu pour le moment</h2><Link className="primary-action" to="/accueil">Voir la carte</Link></section> :
      <div className="saved-orders">{tokens.map((token) => <Link to={`/recu/${token}`} key={token}><span>Commande enregistrée</span><ChevronRight /></Link>)}</div>}
  </main><BottomNav quantity={useCart((state) => state.lines.reduce((sum, line) => sum + line.quantity, 0))} /></div>
}

export function ServicePage() {
  return <main className="client-main"><PageError message="Cette fonctionnalité n’est pas disponible." /><Link to="/accueil">Retour à la carte</Link></main>
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import QRCode from 'qrcode'
import {
  ArrowLeft, Check, Eye, EyeOff, LayoutDashboard, LoaderCircle, LogOut,
  MapPin, Package, Plus, Settings, ShoppingBag, Trash2, Utensils,
} from 'lucide-react'
import { compressImage } from '../../lib/media'
import { formatDate, formatFcfa } from '../../lib/format'
import { getMediaUrl, requireSupabase } from '../../lib/supabase'
import { APP_THEME, resolveThemeColor } from '../../lib/theme'
import type { Database } from '../../types/database'

type Establishment = Database['public']['Tables']['etablissement']['Row']
type Product = Database['public']['Tables']['produits']['Row']

function useProfile() {
  return useQuery({
    queryKey: ['admin-profil'],
    queryFn: async () => {
      const client = requireSupabase()
      const { data: { user }, error: authError } = await client.auth.getUser()
      if (authError) throw authError
      if (!user) return null
      const { data, error } = await client.from('admin_profil').select('*').eq('id', user.id).maybeSingle()
      if (error) throw error
      return data
    },
  })
}

async function signOut(navigate: ReturnType<typeof useNavigate>) {
  const { error } = await requireSupabase().auth.signOut()
  if (error) window.alert(error.message)
  navigate('/admin/connexion')
}

function unlockSound(volume = 45) {
  const context = new AudioContext()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.connect(gain)
  gain.connect(context.destination)
  gain.gain.value = Math.max(0, Math.min(0.15, volume / 100 * 0.15))
  oscillator.frequency.value = 660
  oscillator.start()
  oscillator.stop(context.currentTime + 0.08)
  void context.close()
}

function getAdminErrorMessage(error: unknown) {
  if (error instanceof TypeError && /failed to fetch/i.test(error.message)) {
    return 'Impossible de joindre Supabase. Vérifiez la connexion Internet et les variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans .env, puis redémarrez Vite.'
  }
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

export function AdminLoginPage() {
  const navigate = useNavigate()
  const [identifiant, setIdentifiant] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const { error: loginError } = await requireSupabase().auth.signInWithPassword({ email: identifiant.trim(), password: motDePasse })
    setBusy(false)
    if (loginError) { setError(getAdminErrorMessage(loginError)); return }
    unlockSound()
    navigate('/admin')
  }
  return <main className="admin-login-page">
    <Link to="/accueil" className="text-button"><ArrowLeft size={18} />Retour au site</Link>
    <form className="admin-login-card" onSubmit={(event) => void submit(event)}>
      <p className="eyebrow">Espace sécurisé</p><h1>Administration</h1>
      <label>E-mail administrateur<input required type="email" autoComplete="username" value={identifiant} onChange={(event) => setIdentifiant(event.target.value)} /></label>
      <label>Mot de passe<div className="password-field"><input required type={visible ? 'text' : 'password'} autoComplete="current-password" value={motDePasse} onChange={(event) => setMotDePasse(event.target.value)} /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
      {error && <div className="form-error">{error}</div>}
      <button className="primary-action" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
    </form>
  </main>
}

export function AdminLayout() {
  const navigate = useNavigate()
  const { data: profile, isPending, error } = useProfile()
  if (isPending) return <div className="loading-screen"><LoaderCircle className="spin" /></div>
  if (error) return <main className="admin-content"><div className="form-error">{getAdminErrorMessage(error)}</div></main>
  if (!profile) return <main className="admin-login-page"><div className="admin-login-card"><h1>Connexion requise</h1><Link className="primary-action" to="/admin/connexion">Se connecter</Link></div></main>
  const links = [
    ['/admin', 'Vue générale', LayoutDashboard],
    ['/admin/commandes', 'Commandes', ShoppingBag],
    ['/admin/menu', 'Carte & produits', Utensils],
    ['/admin/emplacements', 'Tables & chambres', MapPin],
    ['/admin/apparence', 'Apparence', Settings],
    ['/admin/compte', 'Mon compte', Settings],
  ] as const
  return <div className="admin-layout">
    <aside className="admin-sidebar"><strong>Administration</strong><nav>{links.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/admin'}><Icon size={18} /><span>{label}</span></NavLink>)}</nav><button className="text-button" onClick={() => void signOut(navigate)}><LogOut size={17} />Déconnexion</button></aside>
    <main className="admin-content"><Outlet /></main>
  </div>
}

function PageHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <header className="admin-page-heading"><p className="eyebrow">Espace administrateur</p><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</header>
}

export function AdminDashboardPage() {
  const { data: orders = [] } = useQuery({
    queryKey: ['admin-commandes'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('commandes').select('*').order('created_at', { ascending: false }).limit(200)
      if (error) throw error
      return data
    },
  })
  const pending = orders.filter((order) => order.statut === 'en_attente')
  const accepted = orders.filter((order) => order.statut === 'validee')
  return <section><PageHeading title="Vue générale" subtitle="Activité et commandes de l’établissement" /><div className="stats-grid">
    <article><span>À valider</span><strong>{pending.length}</strong></article><article><span>Validées</span><strong>{accepted.length}</strong></article><article><span>Total validé</span><strong>{formatFcfa(accepted.reduce((sum, order) => sum + order.total, 0))}</strong></article>
  </div><div className="admin-shortcuts"><Link to="/admin/commandes">Consulter les commandes <span>→</span></Link><Link to="/admin/apparence">Personnaliser l’accueil <span>→</span></Link></div></section>
}

export function AdminOrdersPage() {
  const queryClient = useQueryClient()
  const [soundEnabled, setSoundEnabled] = useState(false)
  const previousPendingIds = useRef<string[] | null>(null)
  const { data: establishment } = useQuery({
    queryKey: ['admin-etablissement'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('etablissement').select('*').eq('id', true).single()
      if (error) throw error
      return data
    },
  })
  const { data: orders = [], isPending, error } = useQuery({
    queryKey: ['admin-commandes'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('commandes').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
  useEffect(() => {
    const client = requireSupabase()
    const channel = client.channel('admin-orders-live').on('postgres_changes', { event: '*', schema: 'public', table: 'commandes' }, () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-commandes'] })
    }).subscribe()
    return () => { void client.removeChannel(channel) }
  }, [queryClient])
  useEffect(() => {
    const pendingIds = orders.filter((order) => order.statut === 'en_attente').map((order) => order.id)
    const previousIds = previousPendingIds.current
    if (previousIds && soundEnabled && establishment?.son_actif && pendingIds.some((id) => !previousIds.includes(id))) {
      unlockSound(establishment.volume_son)
    }
    previousPendingIds.current = pendingIds
  }, [orders, soundEnabled, establishment?.son_actif, establishment?.volume_son])
  useEffect(() => {
    const pending = orders.some((order) => order.statut === 'en_attente')
    if (!pending || !soundEnabled || !establishment?.son_actif) return
    const interval = window.setInterval(() => unlockSound(establishment.volume_son), establishment.intervalle_rappel_sec * 1000)
    return () => window.clearInterval(interval)
  }, [orders, soundEnabled, establishment])
  async function change(id: string, status: 'validee' | 'annulee') {
    const { error } = await requireSupabase().rpc('valider_commande', { p_commande_id: id, p_statut: status })
    if (error) window.alert(error.message)
    else void queryClient.invalidateQueries({ queryKey: ['admin-commandes'] })
  }
  return <section><PageHeading title="Commandes" subtitle="Validation des nouvelles demandes" />
    <button className="button-secondary" onClick={() => { unlockSound(establishment?.volume_son); setSoundEnabled(true) }}>{soundEnabled ? 'Carillon activé' : 'Activer le carillon'}</button>
    <p className="admin-sound-help">{establishment?.son_actif
      ? 'Le carillon sonne à l’arrivée d’une nouvelle commande et rappelle les commandes en attente. Laissez cette page ouverte.'
      : 'Activez le son dans Apparence pour recevoir les alertes de commande.'}</p>
    {isPending && <LoaderCircle className="spin" />}{error && <div className="form-error">{getAdminErrorMessage(error)}</div>}
    {orders.some((order) => order.statut === 'en_attente') && <div className="pending-alert">Commandes en attente · {orders.filter((order) => order.statut === 'en_attente').length} à valider</div>}
    <div className="admin-order-list">{orders.map((order) => <article key={order.id}>
      <div><strong>#{String(order.numero).padStart(4, '0')} · {order.client_prenom} {order.client_nom}</strong><span>{formatDate(order.created_at)} · {order.statut}</span></div><strong>{formatFcfa(order.total)}</strong>
      {order.statut === 'en_attente' && <div className="order-actions"><button className="primary-action" onClick={() => void change(order.id, 'validee')}>Valider</button><button className="button-secondary" onClick={() => void change(order.id, 'annulee')}>Annuler</button></div>}
    </article>)}</div>
  </section>
}

export function AdminMenuPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [nom, setNom] = useState('')
  const [prix, setPrix] = useState('')
  const [description, setDescription] = useState('')
  const [categorieId, setCategorieId] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [categoriesMessage, setCategoriesMessage] = useState('')
  const [optionProduct, setOptionProduct] = useState<string | null>(null)
  const [optionGroupName, setOptionGroupName] = useState('')
  const [optionName, setOptionName] = useState('')
  const [optionPrice, setOptionPrice] = useState('0')
  const [editingProduct, setEditingProduct] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const { data: categories = [], isPending: categoriesPending, error: categoriesError } = useQuery({
    queryKey: ['categories-admin'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('categories').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  const { data: products = [] } = useQuery({
    queryKey: ['produits-admin'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('produits').select('*').order('ordre')
      if (error) throw error
      return data
    },
  })
  async function createCategory() {
    const name = window.prompt('Nom de la catégorie')
    if (!name?.trim()) return
    const { error } = await requireSupabase().from('categories').insert({ nom: name.trim() })
    if (error) setError(error.message)
    else void queryClient.invalidateQueries({ queryKey: ['categories-admin'] })
  }
  async function createStandardCategories() {
    setError('')
    setCategoriesMessage('')
    try {
      const standardNames = ['Entrées', 'Plats principaux', 'Accompagnements', 'Desserts', 'Boissons', 'Menus']
      const normalizeName = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr').trim()
      const existingNames = new Set(categories.map((category) => normalizeName(category.nom)))
      const missingNames = standardNames.filter((name) => !existingNames.has(normalizeName(name)))
      if (!missingNames.length) {
        setCategoriesMessage('Les catégories classiques sont déjà présentes.')
        return
      }
      const nextOrder = Math.max(-1, ...categories.map((category) => category.ordre)) + 1
      const { error } = await requireSupabase().from('categories')
        .insert(missingNames.map((name, index) => ({ nom: name, ordre: nextOrder + index })))
      if (error) { setError(getAdminErrorMessage(error)); return }
      setCategoriesMessage(`${missingNames.length} catégories ajoutées à la carte.`)
      await queryClient.invalidateQueries({ queryKey: ['categories-admin'] })
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    } catch (caught) {
      setError(getAdminErrorMessage(caught))
    }
  }
  async function createProduct(event: FormEvent) {
    event.preventDefault()
    setError('')
    const price = Number(prix)
    if (!Number.isSafeInteger(price) || price < 0) { setError('Le prix doit être un nombre entier positif en FCFA.'); return }
    try {
      let imageUrl: string | null = null
      if (image) {
        const optimized = await compressImage(image)
        const path = `produits/${crypto.randomUUID()}-${optimized.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`
        const { error: uploadError } = await requireSupabase().storage.from('medias').upload(path, optimized)
        if (uploadError) throw uploadError
        imageUrl = path
      }
      const { error } = await requireSupabase().from('produits').insert({ nom: nom.trim(), description: description.trim(), prix: price, categorie_id: categorieId || null, image_url: imageUrl })
      if (error) throw error
      setNom(''); setPrix(''); setDescription(''); setCategorieId(''); setImage(null)
      void queryClient.invalidateQueries({ queryKey: ['produits-admin'] })
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible d’enregistrer le produit.') }
  }
  async function toggle(product: Product) {
    const { error } = await requireSupabase().from('produits').update({ suspendu: !product.suspendu }).eq('id', product.id)
    if (error) setError(error.message)
    else void queryClient.invalidateQueries({ queryKey: ['produits-admin'] })
  }
  function edit(product: Product) {
    setEditingProduct(product.id)
    setEditName(product.nom)
    setEditPrice(String(product.prix))
    setEditDescription(product.description)
  }
  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingProduct) return
    const price = Number(editPrice)
    if (!Number.isSafeInteger(price) || price < 0) { setError('Le prix doit être un entier FCFA positif.'); return }
    const { error } = await requireSupabase().from('produits').update({
      nom: editName.trim(), prix: price, description: editDescription.trim(),
    }).eq('id', editingProduct)
    if (error) setError(error.message)
    else {
      setEditingProduct(null)
      setError('')
      void queryClient.invalidateQueries({ queryKey: ['produits-admin'] })
      void queryClient.invalidateQueries({ queryKey: ['produits'] })
    }
  }
  async function remove(product: Product) {
    if (!window.confirm(`Supprimer « ${product.nom} » ?`)) return
    const { error } = await requireSupabase().from('produits').delete().eq('id', product.id)
    if (error) setError(error.message)
    else void queryClient.invalidateQueries({ queryKey: ['produits-admin'] })
  }
  async function createOption(event: FormEvent) {
    event.preventDefault()
    if (!optionProduct) return
    const supplement = Number(optionPrice)
    if (!Number.isSafeInteger(supplement) || supplement < 0) { setError('Le supplément doit être un entier FCFA positif.'); return }
    setError('')
    const { data: group, error: groupError } = await requireSupabase().from('groupes_options')
      .insert({ produit_id: optionProduct, nom: optionGroupName.trim(), choix_min: 0, choix_max: 1 })
      .select('id').single()
    if (groupError) { setError(groupError.message); return }
    const { error: optionError } = await requireSupabase().from('options_produits')
      .insert({ groupe_id: group.id, nom: optionName.trim(), supplement_prix: supplement })
    if (optionError) { setError(optionError.message); return }
    setOptionProduct(null); setOptionGroupName(''); setOptionName(''); setOptionPrice('0')
  }
  const filtered = products.filter((product) => product.nom.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr')))
  return <section><PageHeading title="Carte & produits" subtitle="Produits visibles sur la carte publique" />
    <div className="admin-toolbar"><input placeholder="Rechercher un produit…" value={search} onChange={(event) => setSearch(event.target.value)} /><button className="button-secondary" onClick={() => void createCategory()}><Plus size={16} />Catégorie</button></div>
    <div className="admin-category-tools">
      <div><strong>Catégories de la carte</strong><span>Entrées, plats, accompagnements, desserts, boissons et menus.</span></div>
      <button className="button-secondary" disabled={categoriesPending || Boolean(categoriesError)} onClick={() => void createStandardCategories()}>
        <Plus size={16} />Ajouter les catégories classiques
      </button>
      {categoriesError && <p className="form-error">{getAdminErrorMessage(categoriesError)}</p>}
      {categoriesMessage && <p className="saved-message"><Check size={16} />{categoriesMessage}</p>}
    </div>
    <form className="admin-form" onSubmit={(event) => void createProduct(event)}><h2>Ajouter un produit</h2>
      <label>Nom<input required maxLength={120} value={nom} onChange={(event) => setNom(event.target.value)} /></label>
      <label>Prix en FCFA<input required type="number" min="0" step="1" value={prix} onChange={(event) => setPrix(event.target.value)} /></label>
      <label>Catégorie<select value={categorieId} onChange={(event) => setCategorieId(event.target.value)}><option value="">Sans catégorie</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.nom}</option>)}</select></label>
      <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label>Photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => setImage(event.target.files?.[0] ?? null)} /></label>
      {error && <div className="form-error">{error}</div>}<button className="primary-action">Enregistrer le produit</button>
    </form>
    <div className="admin-product-list">{filtered.map((product) => <article key={product.id}>
      {getMediaUrl(product.image_url) ? <img src={getMediaUrl(product.image_url) ?? ''} alt="" /> : <Package size={22} />}
      <div><strong>{product.nom}</strong><span>{formatFcfa(product.prix)} {product.suspendu && '· Suspendu'}</span></div>
      <button className="button-secondary" onClick={() => edit(product)}>Modifier</button><button className="button-secondary" onClick={() => void toggle(product)}>{product.suspendu ? 'Réactiver' : 'Suspendre'}</button><button className="button-secondary" onClick={() => setOptionProduct(optionProduct === product.id ? null : product.id)}>Ajouter une option</button><button className="icon-button" aria-label="Supprimer" onClick={() => void remove(product)}><Trash2 size={17} /></button>
      {editingProduct === product.id && <form className="product-option-form" onSubmit={(event) => void saveEdit(event)}>
        <label>Nom<input required value={editName} onChange={(event) => setEditName(event.target.value)} /></label>
        <label>Prix FCFA<input required type="number" min="0" step="1" value={editPrice} onChange={(event) => setEditPrice(event.target.value)} /></label>
        <label>Description<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} /></label>
        <button className="primary-action">Enregistrer la modification</button>
      </form>}
      {optionProduct === product.id && <form className="product-option-form" onSubmit={(event) => void createOption(event)}>
        <label>Groupe<input required value={optionGroupName} onChange={(event) => setOptionGroupName(event.target.value)} placeholder="Ex. Supplément" /></label>
        <label>Option<input required value={optionName} onChange={(event) => setOptionName(event.target.value)} placeholder="Ex. Fromage" /></label>
        <label>Supplément FCFA<input required type="number" min="0" step="1" value={optionPrice} onChange={(event) => setOptionPrice(event.target.value)} /></label>
        <button className="primary-action">Enregistrer l’option</button>
      </form>}
    </article>)}</div>
  </section>
}

export function AdminLocationsPage() {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [type, setType] = useState<'table' | 'chambre'>('table')
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null)
  const [error, setError] = useState('')
  const { data: establishment } = useQuery({
    queryKey: ['admin-etablissement'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('etablissement').select('*').eq('id', true).single()
      if (error) throw error
      return data
    },
  })
  const { data: locations = [] } = useQuery({
    queryKey: ['emplacements-admin'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('emplacements').select('*').order('created_at')
      if (error) throw error
      return data
    },
  })
  function capture() {
    setError('')
    if (!navigator.geolocation) { setError('La géolocalisation n’est pas disponible.'); return }
    navigator.geolocation.getCurrentPosition(({ coords }) => setPosition({ latitude: coords.latitude, longitude: coords.longitude }), () => setError('Autorisez la géolocalisation pour créer l’emplacement.'), { enableHighAccuracy: true, timeout: 12000 })
  }
  async function create(event: FormEvent) {
    event.preventDefault()
    if (!position) { setError('Capturez la position GPS avant de créer l’emplacement.'); return }
    const { error } = await requireSupabase().from('emplacements').insert({ nom: name.trim(), categorie_lieu: type, ...position })
    if (error) setError(error.message)
    else { setName(''); setPosition(null); void queryClient.invalidateQueries({ queryKey: ['emplacements-admin'] }) }
  }
  async function remove(id: string) {
    if (!window.confirm('Supprimer cet emplacement et son QR ?')) return
    const { error } = await requireSupabase().from('emplacements').delete().eq('id', id)
    if (error) setError(error.message)
    else void queryClient.invalidateQueries({ queryKey: ['emplacements-admin'] })
  }
  async function downloadQr(location: typeof locations[number]) {
    try {
      const qr = await QRCode.toDataURL(`${window.location.origin}/e/${location.token}`, { width: 700, margin: 2, color: { dark: APP_THEME.primary, light: '#FFFFFF' } })
      const image = new Image()
      image.src = qr
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 900; canvas.height = 1050
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Impossible de créer l’image du QR.')
      context.fillStyle = '#FFFFFF'; context.fillRect(0, 0, canvas.width, canvas.height)
      context.textAlign = 'center'; context.fillStyle = APP_THEME.primary; context.font = '700 32px sans-serif'
      context.fillText(establishment?.nom || 'Établissement', 450, 80, 820)
      context.drawImage(image, 100, 130, 700, 700)
      context.font = '800 48px sans-serif'; context.fillText(`${location.categorie_lieu === 'table' ? 'Table' : 'Chambre'} ${location.nom}`, 450, 920, 820)
      const anchor = document.createElement('a'); anchor.download = `qr-${location.categorie_lieu}-${location.nom}.png`; anchor.href = canvas.toDataURL('image/png'); anchor.click()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de générer le QR.') }
  }
  const groups = [
    { type: 'table' as const, label: 'Tables' },
    { type: 'chambre' as const, label: 'Chambres' },
  ]
  return <section><PageHeading title="Tables & chambres" subtitle="Chaque emplacement possède un QR code unique" />
    <form className="admin-form" onSubmit={(event) => void create(event)}><h2>Créer un emplacement</h2>
      <label>Type<select value={type} onChange={(event) => setType(event.target.value as 'table' | 'chambre')}><option value="table">Table</option><option value="chambre">Chambre</option></select></label>
      <label>Nom<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. 7 ou Suite 2" /></label>
      <button type="button" className="button-secondary" onClick={capture}><MapPin size={16} />{position ? 'Position capturée' : 'Capturer ma position GPS actuelle'}</button>
      {position && <small>{position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}</small>}
      {error && <div className="form-error">{error}</div>}<button className="primary-action" disabled={!position}>Créer l’emplacement</button>
    </form>
    {groups.map((group) => <section key={group.type} className="location-group"><h2>{group.label}</h2><div className="location-list">
      {locations.filter((location) => location.categorie_lieu === group.type).map((location) => <article key={location.id}><MapPin size={19} /><div><strong>{location.nom}</strong><small>{location.latitude.toFixed(4)}, {location.longitude.toFixed(4)}</small></div><button className="button-secondary" onClick={() => void downloadQr(location)}>Télécharger le QR PNG</button><button className="icon-button" aria-label="Supprimer" onClick={() => void remove(location.id)}><Trash2 size={17} /></button></article>)}
    </div></section>)}
  </section>
}

async function uploadMedia(file: File, folder: string) {
  const optimized = await compressImage(file)
  const path = `${folder}/${crypto.randomUUID()}-${optimized.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`
  const { error } = await requireSupabase().storage.from('medias').upload(path, optimized)
  if (error) throw error
  return path
}

export function AdminSettingsPage() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState<Partial<Establishment>>({})
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const { data, isPending } = useQuery({
    queryKey: ['admin-etablissement'],
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('etablissement').select('*').eq('id', true).single()
      if (error) throw error
      return data
    },
  })
  useEffect(() => {
    if (data) setForm({
      ...data,
      couleur_principale: resolveThemeColor(data.couleur_principale, 'primary'),
      couleur_accent: resolveThemeColor(data.couleur_accent, 'accent'),
    })
  }, [data])
  async function setImage(field: 'logo_url' | 'fond_accueil_url', file?: File) {
    if (!file) return
    try {
      const path = await uploadMedia(file, field === 'logo_url' ? 'logos' : 'accueil')
      setForm((current) => ({ ...current, [field]: path }))
    }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Échec du téléversement.') }
  }
  async function save(event: FormEvent) {
    event.preventDefault(); setError(''); setSaved(false)
    const { error } = await requireSupabase().from('etablissement').update({
      nom: form.nom, logo_url: form.logo_url, fond_accueil_url: form.fond_accueil_url,
      message_bienvenue: form.message_bienvenue, sous_titre_bienvenue: form.sous_titre_bienvenue,
      commandes_ouvertes: form.commandes_ouvertes, adresse: form.adresse, telephone: form.telephone,
      couleur_principale: form.couleur_principale, couleur_accent: form.couleur_accent,
      gps_actif: form.gps_actif, distance_max_table: form.distance_max_table,
      distance_max_chambre: form.distance_max_chambre, son_actif: form.son_actif,
      volume_son: form.volume_son, intervalle_rappel_sec: form.intervalle_rappel_sec,
    }).eq('id', true)
    if (error) setError(error.message)
    else {
      setSaved(true)
      await queryClient.invalidateQueries({ queryKey: ['etablissement'] })
      await queryClient.invalidateQueries({ queryKey: ['admin-etablissement'] })
    }
  }
  if (isPending) return <LoaderCircle className="spin" />
  const set = <K extends keyof Establishment>(field: K, value: Establishment[K]) => setForm((current) => ({ ...current, [field]: value }))
  return <section><PageHeading title="Apparence & établissement" subtitle="Les changements se reflètent sur la carte client" />
    <form className="admin-form" onSubmit={(event) => void save(event)}>
      <label>Nom de l’établissement<input required value={form.nom ?? ''} onChange={(event) => set('nom', event.target.value)} /></label>
      <label>Logo<input type="file" accept="image/*" onChange={(event) => void setImage('logo_url', event.target.files?.[0])} /></label>{getMediaUrl(form.logo_url ?? null) && <img className="admin-preview-logo" src={getMediaUrl(form.logo_url ?? null) ?? ''} alt="Aperçu du logo" />}
      <label>Photo du restaurant<input type="file" accept="image/*" onChange={(event) => void setImage('fond_accueil_url', event.target.files?.[0])} /></label>
      <label>Message d’accueil<input value={form.message_bienvenue ?? ''} onChange={(event) => set('message_bienvenue', event.target.value)} /></label>
      <label>Sous-titre d’accueil<textarea value={form.sous_titre_bienvenue ?? ''} onChange={(event) => set('sous_titre_bienvenue', event.target.value)} /></label>
      <label>Adresse<input value={form.adresse ?? ''} onChange={(event) => set('adresse', event.target.value)} /></label>
      <label>Téléphone<input value={form.telephone ?? ''} onChange={(event) => set('telephone', event.target.value)} /></label>
      <div className="form-row"><label>Couleur principale<input type="color" value={resolveThemeColor(form.couleur_principale, 'primary')} onChange={(event) => set('couleur_principale', event.target.value)} /></label><label>Couleur d’accent<input type="color" value={resolveThemeColor(form.couleur_accent, 'accent')} onChange={(event) => set('couleur_accent', event.target.value)} /></label></div>
      <label className="check-label"><input type="checkbox" checked={form.commandes_ouvertes ?? true} onChange={(event) => set('commandes_ouvertes', event.target.checked)} />Commandes ouvertes</label>
      <label className="check-label"><input type="checkbox" checked={form.gps_actif ?? false} onChange={(event) => set('gps_actif', event.target.checked)} />Contrôler la distance GPS à la commande</label>
      {error && <div className="form-error">{error}</div>}{saved && <p className="saved-message"><Check size={16} />Modifications enregistrées.</p>}
      <button className="primary-action">Enregistrer les modifications</button>
    </form>
  </section>
}

export function AdminAccountPage() {
  const queryClient = useQueryClient()
  const { data: profile } = useProfile()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (profile) setName(profile.nom_complet) }, [profile])
  useEffect(() => { void requireSupabase().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? '')) }, [])
  async function save(event: FormEvent) {
    event.preventDefault(); setError(''); setSaved(false)
    const client = requireSupabase()
    const changes: { email?: string; password?: string } = {}
    if (email.trim()) changes.email = email.trim()
    if (password) changes.password = password
    if (Object.keys(changes).length) {
      const { error: authError } = await client.auth.updateUser(changes)
      if (authError) { setError(authError.message); return }
    }
    if (profile) {
      const { error: profileError } = await client.from('admin_profil').update({ nom_complet: name.trim(), identifiant: email.trim() }).eq('id', profile.id)
      if (profileError) { setError(profileError.message); return }
    }
    setPassword(''); setSaved(true)
    void queryClient.invalidateQueries({ queryKey: ['admin-profil'] })
  }
  return <section><PageHeading title="Mon compte" subtitle="Mettre à jour vos informations de connexion" /><form className="admin-form" onSubmit={(event) => void save(event)}>
    <label>Nom affiché<input value={name} onChange={(event) => setName(event.target.value)} /></label><label>E-mail administrateur<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
    <label>Nouveau mot de passe<div className="password-field"><input type={visible ? 'text' : 'password'} minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} /><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Masquer' : 'Afficher'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
    {error && <div className="form-error">{error}</div>}{saved && <p className="saved-message"><Check size={16} />Compte mis à jour.</p>}<button className="primary-action">Enregistrer</button>
  </form></section>
}

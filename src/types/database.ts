export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type Table<Row, Insert = Partial<Row>, Update = Partial<Insert>> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type CommandStatus = 'en_attente' | 'validee' | 'annulee'

export type Database = {
  public: {
    Tables: {
      etablissement: Table<{
        id: boolean
        nom: string
        logo_url: string | null
        fond_accueil_url: string | null
        message_bienvenue: string
        sous_titre_bienvenue: string
        commandes_ouvertes: boolean
        adresse: string
        telephone: string
        couleur_principale: string
        couleur_accent: string
        horaires: Json
        gps_actif: boolean
        distance_max_table: number
        distance_max_chambre: number
        son_actif: boolean
        volume_son: number
        intervalle_rappel_sec: number
        updated_at: string
      }>
      admin_profil: Table<{
        id: string
        singleton: boolean
        nom_complet: string
        identifiant: string
        created_at: string
        updated_at: string
      }>
      emplacements: Table<{
        id: string
        categorie_lieu: 'table' | 'chambre'
        nom: string
        token: string
        latitude: number
        longitude: number
        created_at: string
      }>
      categories: Table<{
        id: string
        nom: string
        image_url: string | null
        ordre: number
        created_at: string
      }>
      produits: Table<{
        id: string
        categorie_id: string | null
        nom: string
        description: string
        prix: number
        image_url: string | null
        temps_prep: number
        suspendu: boolean
        ordre: number
        stock: number | null
        created_at: string
      }>
      groupes_options: Table<{
        id: string
        produit_id: string
        nom: string
        choix_min: number
        choix_max: number
        ordre: number
      }>
      options_produits: Table<{
        id: string
        groupe_id: string
        nom: string
        supplement_prix: number
        ordre: number
      }>
      commandes: Table<{
        id: string
        numero: number
        suivi_token: string
        idempotence_key: string
        emplacement_id: string
        client_nom: string
        client_prenom: string
        remarques: string
        total: number
        statut: CommandStatus
        motif_annulation: string | null
        position_verifiee: boolean | null
        created_at: string
      }>
      details_commandes: Table<{
        id: string
        commande_id: string
        produit_id: string | null
        nom_produit: string
        quantite: number
        prix_unitaire: number
        options_choisies: Json
        remarque_ligne: string
        sous_total: number
      }>
    }
    Views: Record<string, never>
    Functions: {
      est_admin: { Args: Record<string, never>; Returns: boolean }
      get_emplacement_par_token: {
        Args: { p_token: string }
        Returns: {
          id: string
          categorie_lieu: 'table' | 'chambre'
          nom: string
          latitude: number
          longitude: number
          etablissement: Json
        }[]
      }
      creer_commande: {
        Args: {
          p_emplacement_id: string
          p_client_nom: string
          p_client_prenom: string
          p_remarques: string
          p_articles: Json
          p_idempotence_key: string
          p_latitude?: number | null
          p_longitude?: number | null
        }
        Returns: {
          commande_id: string
          numero: number
          suivi_token: string
          total: number
        }[]
      }
      suivre_commande: {
        Args: { p_suivi_token: string }
        Returns: {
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
        }[]
      }
      valider_commande: {
        Args: { p_commande_id: string; p_statut: 'validee' | 'annulee' }
        Returns: undefined
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

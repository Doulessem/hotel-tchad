import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Database } from '../types/database'

export type Product = Database['public']['Tables']['produits']['Row']

export type SelectedOption = {
  optionId: string
  groupeId: string
  nomGroupe: string
  nom: string
  supplement: number
}

type CartLine = {
  product: Product
  quantity: number
  options: SelectedOption[]
  remarque: string
}

type CartState = {
  lines: CartLine[]
  nom: string
  prenom: string
  remarques: string
  emplacementId: string | null
  emplacementLabel: string | null
  emplacementToken: string | null
  idempotenceKey: string
  add: (product: Product, options?: SelectedOption[], remarque?: string) => void
  decrement: (productId: string, options?: SelectedOption[]) => void
  setClient: (nom: string, prenom: string, remarques: string) => void
  setEmplacement: (id: string | null, label: string | null, token: string | null) => void
  clear: () => void
  renew: () => void
}

const makeKey = () => crypto.randomUUID()
const optionKey = (options: SelectedOption[]) =>
  options.map((option) => option.optionId).sort().join(',')

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      nom: '',
      prenom: '',
      remarques: '',
      emplacementId: null,
      emplacementLabel: null,
      emplacementToken: null,
      idempotenceKey: makeKey(),
      add: (product, options = [], remarque = '') =>
        set((state) => {
          const found = state.lines.find((line) =>
            line.product.id === product.id
            && optionKey(line.options) === optionKey(options)
            && line.remarque === remarque
          )
          return {
            lines: found
              ? state.lines.map((line) => line === found ? { ...line, quantity: line.quantity + 1 } : line)
              : [...state.lines, { product, quantity: 1, options, remarque }],
          }
        }),
      decrement: (productId, options = []) =>
        set((state) => ({
          lines: state.lines
            .map((line) =>
              line.product.id === productId && optionKey(line.options) === optionKey(options)
                ? { ...line, quantity: line.quantity - 1 }
                : line
            )
            .filter((line) => line.quantity > 0),
        })),
      setClient: (nom, prenom, remarques) => set({ nom, prenom, remarques }),
      setEmplacement: (emplacementId, emplacementLabel, emplacementToken) =>
        set({ emplacementId, emplacementLabel, emplacementToken }),
      clear: () => set({
        lines: [],
        nom: '',
        prenom: '',
        remarques: '',
        idempotenceKey: makeKey(),
      }),
      renew: () => set({ idempotenceKey: makeKey() }),
    }),
    { name: 'pwa-commande-panier-v1' },
  ),
)

export function formatFcfa(amount: number): string {
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)
  return `${formatted.replace(/[\u00a0\u202f]/g, '\u00a0')} FCFA`
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Ndjamena',
  }).format(new Date(value))
}

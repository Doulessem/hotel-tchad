export const APP_THEME = {
  primary: '#111111',
  accent: '#F47700',
} as const

const previousDefaults = {
  primary: ['#0A3622', '#12392A', '#8D24C8', '#50136B'],
  accent: ['#E85D04', '#D66A32', '#F47700'],
} as const

export function resolveThemeColor(value: string | null | undefined, role: keyof typeof APP_THEME) {
  const color = value?.trim()
  if (!color || previousDefaults[role].some((previous) => color.toLowerCase() === previous.toLowerCase())) {
    return APP_THEME[role]
  }
  return color
}

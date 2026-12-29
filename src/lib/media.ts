const rasterImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])

export async function compressImage(file: File, maximumEdge = 800): Promise<File> {
  if (!rasterImageTypes.has(file.type)) return file

  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, maximumEdge / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('La compression de l’image a échoué.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result)
        else reject(new Error('La conversion de l’image a échoué.'))
      }, 'image/webp', 0.82)
    })
    const baseName = file.name.replace(/\.[^.]+$/, '')
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' })
  } finally {
    bitmap.close()
  }
}

export async function validateVideoDuration(file: File, maximumSeconds: number): Promise<void> {
  const url = URL.createObjectURL(file)
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const video = document.createElement('video')
      video.preload = 'metadata'
      video.onloadedmetadata = () => resolve(video.duration)
      video.onerror = () => reject(new Error('Impossible de lire la durée de la vidéo.'))
      video.src = url
    })
    if (!Number.isFinite(duration) || duration > maximumSeconds) {
      throw new Error(`La vidéo doit durer ${maximumSeconds} secondes maximum.`)
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

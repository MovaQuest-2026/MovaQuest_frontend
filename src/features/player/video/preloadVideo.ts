// Передзавантаження файлових відео: прихований <video preload="auto"> гріє HTTP-кеш браузера,
// а його перший кадр стає обкладинкою (blob:), тож обкладинка збігається з першим кадром відео.

const pending = new Map<string, Promise<string | null>>()
const frames = new Map<string, string>()
// Тримаємо кілька останніх елементів, щоб браузер не перервав буферизацію після збирача сміття.
const alive: { v: HTMLVideoElement; src: string }[] = []
const KEEP = 3

/** Перший кадр уже передзавантаженого відео або undefined. */
export function firstFrame(src: string): string | undefined {
  return frames.get(src)
}

/** Починає завантажувати відео; повертає URL першого кадру (null, якщо не вдалося). */
export function preloadVideo(src: string): Promise<string | null> {
  let hit = pending.get(src)
  if (hit) return hit
  hit = new Promise<string | null>((resolve) => {
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.addEventListener('error', () => resolve(null), { once: true })
    v.addEventListener('loadeddata', () => {
      const canvas = document.createElement('canvas')
      canvas.width = v.videoWidth
      canvas.height = v.videoHeight
      const ctx = canvas.getContext('2d')
      if (!ctx || !canvas.width) return resolve(null)
      ctx.drawImage(v, 0, 0)
      canvas.toBlob((blob) => {
        if (!blob) return resolve(null)
        const url = URL.createObjectURL(blob)
        frames.set(src, url)
        resolve(url)
      }, 'image/jpeg', 0.85)
    }, { once: true })
    v.src = src
    alive.push({ v, src })
    if (alive.length > KEEP) {
      const old = alive.shift()!
      old.v.removeAttribute('src')
      old.v.load()
      // Не встигло дати кадр: наступний виклик почне заново.
      if (!frames.has(old.src)) pending.delete(old.src)
    }
  })
  pending.set(src, hit)
  hit.then((url) => { if (!url) pending.delete(src) })
  return hit
}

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

// Зменшені перші кадри (data:, ~10 KB) переживають перезавантаження: з них обкладинки карток (LessonCover).
// Окремо відео заради обкладинок не вантажимо: бекенд читає кожне відео з Postgres цілим, і паралельні запити його валять.
const SAVED_KEY = 'mq-first-frames'
const SAVED_MAX = 80
const THUMB_WIDTH = 180

function readSaved(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

/** Збережений перший кадр відео (з будь-якої сесії) або undefined. */
export function savedFrame(src: string): string | undefined {
  return readSaved()[src]
}

function saveFrame(src: string, v: HTMLVideoElement) {
  const canvas = document.createElement('canvas')
  canvas.width = THUMB_WIDTH
  canvas.height = Math.round((v.videoHeight / v.videoWidth) * THUMB_WIDTH)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
  try {
    const saved = readSaved()
    delete saved[src]
    saved[src] = canvas.toDataURL('image/jpeg', 0.7)
    const keys = Object.keys(saved)
    for (const k of keys.slice(0, Math.max(0, keys.length - SAVED_MAX))) delete saved[k]
    localStorage.setItem(SAVED_KEY, JSON.stringify(saved))
  } catch {
    // Немає місця або localStorage вимкнено: обкладинка просто лишиться картинкою з каталогу.
  }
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
      saveFrame(src, v)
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

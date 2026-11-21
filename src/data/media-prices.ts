/**
 * Manually maintained price estimates for specific media model names.
 * Used only for F/P when Artificial Analysis free media payloads omit pricing.
 * Image: USD per 1,000 images. Speech: USD per 1M characters.
 * A newer version or additional configuration must never inherit an older hint.
 */
export const MEDIA_PRICE_HINTS: {
  names: string[]
  kind: 'image' | 'speech'
  price: number
  label: 'per_1k_images' | 'per_1m_chars'
}[] = [
  { names: ['GPT Image 2 (high)'], kind: 'image', price: 160, label: 'per_1k_images' },
  { names: ['GPT Image 2'], kind: 'image', price: 80, label: 'per_1k_images' },
  { names: ['GPT Image 1.5 (high)'], kind: 'image', price: 133, label: 'per_1k_images' },
  { names: ['GPT Image 1'], kind: 'image', price: 40, label: 'per_1k_images' },
  { names: ['FLUX 1.1 Pro'], kind: 'image', price: 40, label: 'per_1k_images' },
  { names: ['FLUX 1 Pro', 'FLUX Pro'], kind: 'image', price: 50, label: 'per_1k_images' },
  { names: ['FLUX 1 Dev', 'FLUX Dev'], kind: 'image', price: 25, label: 'per_1k_images' },
  { names: ['FLUX 1 Schnell', 'FLUX Schnell'], kind: 'image', price: 3, label: 'per_1k_images' },
  { names: ['Imagen 4'], kind: 'image', price: 40, label: 'per_1k_images' },
  { names: ['Imagen 3'], kind: 'image', price: 30, label: 'per_1k_images' },
  { names: ['DALL-E 3'], kind: 'image', price: 80, label: 'per_1k_images' },
  { names: ['Recraft'], kind: 'image', price: 40, label: 'per_1k_images' },
  { names: ['Ideogram'], kind: 'image', price: 60, label: 'per_1k_images' },
  { names: ['Stable Diffusion 3', 'SD3'], kind: 'image', price: 35, label: 'per_1k_images' },
  { names: ['Sonic 3'], kind: 'speech', price: 45, label: 'per_1m_chars' },
  { names: ['Sonic'], kind: 'speech', price: 40, label: 'per_1m_chars' },
  { names: ['Eleven', 'ElevenLabs', 'Eleven Turbo', 'Eleven Multilingual'], kind: 'speech', price: 180, label: 'per_1m_chars' },
  { names: ['TTS-1 HD'], kind: 'speech', price: 30, label: 'per_1m_chars' },
  { names: ['TTS-1'], kind: 'speech', price: 15, label: 'per_1m_chars' },
  { names: ['Realtime TTS'], kind: 'speech', price: 50, label: 'per_1m_chars' },
  { names: ['Azure Neural', 'Azure TTS'], kind: 'speech', price: 16, label: 'per_1m_chars' },
]

const identity = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

export function lookupMediaPrice(
  name: string,
  _slug: string,
  kind: 'image' | 'speech',
): { price: number; label: 'per_1k_images' | 'per_1m_chars' } | null {
  // A generic/older slug cannot override a name containing a newer version or qualifier.
  const key = identity(name)
  for (const hint of MEDIA_PRICE_HINTS) {
    if (hint.kind !== kind) continue
    if (hint.names.some((supported) => identity(supported) === key)) return { price: hint.price, label: hint.label }
  }
  return null
}

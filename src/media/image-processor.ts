export const ALLOWED_IMAGE_MIME_RE = /^image\/(png|jpeg|webp)$/i
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const LOGO_MAX_SIDE = 256
export const PORTRAIT_MAX_SIDE = 720

export type ImageEncoder = (file: File, maxSide: number) => Promise<string>

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_MIME_RE.test(file.type)) {
    return '请选择 JPG、PNG 或 WebP 图片'
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return '请使用 4 MB 以内的图片'
  }
  return null
}

export function encodeImageWithCanvas(file: File, maxSide: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      try {
        const longestSide = Math.max(image.naturalWidth, image.naturalHeight, 1)
        const ratio = Math.min(1, maxSide / longestSide)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('图片处理失败，请换一张图片'))
          return
        }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png'))
      } catch {
        reject(new Error('图片处理失败，请换一张图片'))
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('无法读取这张图片，请重新选择'))
    }

    image.src = objectUrl
  })
}

export async function processImageFile(
  file: File,
  maxSide: number,
  encoder: ImageEncoder = encodeImageWithCanvas,
): Promise<string> {
  const validationError = validateImageFile(file)
  if (validationError) {
    throw new Error(validationError)
  }
  const dataUrl = await encoder(file, maxSide)
  if (!dataUrl.startsWith('data:image/')) {
    throw new Error('图片处理失败，请换一张图片')
  }
  return dataUrl
}

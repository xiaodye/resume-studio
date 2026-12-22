export const ALLOWED_IMAGE_MIME_RE = /^image\/(png|jpeg|webp)$/i
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const LOGO_MAX_SIDE = 256
export const PORTRAIT_MAX_SIDE = 720

export type ImageEncoder = (file: File, maxSide: number) => Promise<string>

export function computeProportionalSize(
  naturalWidth: number,
  naturalHeight: number,
  maxSide: number,
): { width: number; height: number } {
  const safeWidth = Math.max(1, naturalWidth)
  const safeHeight = Math.max(1, naturalHeight)
  const longestSide = Math.max(safeWidth, safeHeight)
  const ratio = Math.min(1, maxSide / longestSide)
  return {
    width: Math.max(1, Math.round(safeWidth * ratio)),
    height: Math.max(1, Math.round(safeHeight * ratio)),
  }
}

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
        const { width, height } = computeProportionalSize(
          image.naturalWidth,
          image.naturalHeight,
          maxSide,
        )
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('图片处理失败，请换一张图片'))
          return
        }
        ctx.drawImage(image, 0, 0, width, height)
        // Preserve PNG transparency for logos and PNG inputs; use compressed JPEG for large opaque photos
        const outputMime =
          maxSide > LOGO_MAX_SIDE && file.type !== 'image/png' ? 'image/jpeg' : 'image/png'
        const dataUrl =
          outputMime === 'image/jpeg'
            ? canvas.toDataURL('image/jpeg', 0.86)
            : canvas.toDataURL('image/png')
        resolve(dataUrl)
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

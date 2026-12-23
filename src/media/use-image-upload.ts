import { type ChangeEvent, useRef, useState } from 'react'

import { type ImageEncoder, processImageFile } from '@/media/image-processor'

export interface UseImageUploadOptions {
  maxSide: number
  encodeImage?: ImageEncoder
  onSuccess: (dataUrl: string, file: File) => void
}

export function useImageUpload({ maxSide, encodeImage, onSuccess }: UseImageUploadOptions) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)

  const openFilePicker = () => {
    inputRef.current?.click()
  }

  const clearError = () => {
    setError(null)
  }

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setError(null)
    setIsProcessing(true)
    let dataUrl: string
    try {
      dataUrl = await processImageFile(file, maxSide, encodeImage)
    } catch (err) {
      setIsProcessing(false)
      setError(err instanceof Error ? err.message : '图片处理失败，请换一张图片')
      return
    }
    setIsProcessing(false)
    onSuccess(dataUrl, file)
  }

  return {
    inputRef,
    error,
    isProcessing,
    openFilePicker,
    clearError,
    handleFileChange,
  }
}

import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react'

import { type RichTextValue } from '@/domain/resume-schema'
import {
  isRichTextEmpty,
  parseElementToInlineNodes,
  renderInlineNodesToElement,
} from '@/rich-text/inline-dom'

export type InlineRichTextTag = 'h1' | 'h2' | 'p' | 'div' | 'span' | 'li'

export interface InlineRichTextProps {
  as?: InlineRichTextTag
  value: RichTextValue
  revision: number
  onChange: (next: RichTextValue) => void
  multiline?: boolean
  className?: string
  ariaLabel: string
  dataField: string
}

function insertInlineBreakAtSelection(container: HTMLElement): boolean {
  const doc = container.ownerDocument
  const selection = doc.getSelection()
  if (!selection || selection.rangeCount === 0) return false

  const range = selection.getRangeAt(0)
  if (!container.contains(range.commonAncestorContainer)) return false

  range.deleteContents()

  const br = doc.createElement('br')
  range.insertNode(br)

  // Check if there is any visible content after the inserted <br>.
  // If not, ensure a sentinel <br> follows so the browser places the caret on the new line.
  const hasTrailingContent = (() => {
    let sibling: Node | null = br.nextSibling
    while (sibling) {
      if (sibling.nodeType === Node.TEXT_NODE && (sibling.textContent ?? '').length > 0) {
        return true
      }
      if (sibling.nodeType === Node.ELEMENT_NODE) {
        return true
      }
      sibling = sibling.nextSibling
    }
    return false
  })()

  if (!hasTrailingContent) {
    const sentinel = doc.createElement('br')
    sentinel.setAttribute('data-sentinel', 'true')
    br.parentNode?.insertBefore(sentinel, br.nextSibling)
  }

  const nextRange = doc.createRange()
  nextRange.setStartAfter(br)
  nextRange.collapse(true)
  selection.removeAllRanges()
  selection.addRange(nextRange)

  return true
}

export function InlineRichText({
  as = 'span',
  value,
  revision,
  onChange,
  multiline = false,
  className,
  ariaLabel,
  dataField,
}: InlineRichTextProps) {
  const elementRef = useRef<HTMLElement | null>(null)
  const isComposingRef = useRef(false)
  const latestValueRef = useRef<RichTextValue>(value)
  latestValueRef.current = value
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const syncEmptyAttribute = (el: HTMLElement, nodes: RichTextValue) => {
    if (isRichTextEmpty(nodes)) {
      el.setAttribute('data-empty', 'true')
    } else {
      el.removeAttribute('data-empty')
    }
  }

  // Only synchronize DOM from model on mount or when external revision increments.
  // Never overwrite DOM while the user is typing so caret position never jumps.
  useLayoutEffect(() => {
    const el = elementRef.current
    if (!el) return
    renderInlineNodesToElement(el, latestValueRef.current)
    syncEmptyAttribute(el, latestValueRef.current)
  }, [revision])

  useEffect(() => {
    const el = elementRef.current
    if (!el) return
    const handleBeforeInput = (event: InputEvent) => {
      if (isComposingRef.current || event.isComposing) return
      if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
        event.preventDefault()
        if (!multiline) return
        if (insertInlineBreakAtSelection(el)) {
          const parsed = parseElementToInlineNodes(el)
          syncEmptyAttribute(el, parsed)
          onChangeRef.current(parsed)
        }
      }
    }

    el.addEventListener('beforeinput', handleBeforeInput)
    return () => {
      el.removeEventListener('beforeinput', handleBeforeInput)
    }
  }, [multiline])

  const emitFromDom = () => {
    const el = elementRef.current
    if (!el) return
    const parsed = parseElementToInlineNodes(el)
    syncEmptyAttribute(el, parsed)
    onChangeRef.current(parsed)
  }

  const handleInput = (_event: FormEvent<HTMLElement>) => {
    if (isComposingRef.current) return
    emitFromDom()
  }

  const handleCompositionStart = () => {
    isComposingRef.current = true
  }

  const handleCompositionEnd = () => {
    isComposingRef.current = false
    emitFromDom()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter') return

    // Do not intercept Enter while Chinese/Japanese/Korean IME is composing.
    const nativeEvent = event.nativeEvent as globalThis.KeyboardEvent
    if (isComposingRef.current || nativeEvent.isComposing || nativeEvent.keyCode === 229) {
      return
    }

    event.preventDefault()
    if (!multiline) return

    const el = elementRef.current
    if (!el) return

    if (insertInlineBreakAtSelection(el)) {
      emitFromDom()
    }
  }

  const handleBlur = () => {
    const el = elementRef.current
    if (!el) return
    const parsed = parseElementToInlineNodes(el)
    if (isRichTextEmpty(parsed) && el.innerHTML !== '') {
      el.textContent = ''
    }
    syncEmptyAttribute(el, parsed)
  }

  const Tag = as

  return (
    <Tag
      ref={elementRef as never}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      aria-label={ariaLabel}
      data-field={dataField}
      className={className}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onCompositionStart={handleCompositionStart}
      onCompositionEnd={handleCompositionEnd}
      onBlur={handleBlur}
    />
  )
}

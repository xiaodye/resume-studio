import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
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

function hasVisibleContentAfter(node: Node, boundary: HTMLElement): boolean {
  let current: Node | null = node
  while (current && current !== boundary) {
    let sibling = current.nextSibling
    while (sibling) {
      if (sibling.nodeType === Node.TEXT_NODE && (sibling.textContent ?? '').length > 0) {
        return true
      }
      if (sibling.nodeType === Node.ELEMENT_NODE) {
        const el = sibling as HTMLElement
        if (el.getAttribute('data-sentinel') !== 'true') {
          return true
        }
      }
      sibling = sibling.nextSibling
    }
    current = current.parentNode
  }
  return false
}

function pruneObsoleteSentinels(container: HTMLElement): void {
  const sentinels = container.querySelectorAll('br[data-sentinel="true"]')
  for (const sentinel of Array.from(sentinels)) {
    const prev = sentinel.previousSibling
    const precededByBreak =
      prev !== null &&
      prev.nodeType === Node.ELEMENT_NODE &&
      (prev as HTMLElement).tagName.toUpperCase() === 'BR'
    if (!precededByBreak || hasVisibleContentAfter(sentinel, container)) {
      sentinel.remove()
    }
  }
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

  const needsSentinel = !hasVisibleContentAfter(br, container)
  const existingSentinelAfter =
    br.nextSibling !== null &&
    br.nextSibling.nodeType === Node.ELEMENT_NODE &&
    (br.nextSibling as HTMLElement).getAttribute('data-sentinel') === 'true'

  if (needsSentinel && !existingSentinelAfter) {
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

  const emitFromDom = useCallback(() => {
    const el = elementRef.current
    if (!el) return
    pruneObsoleteSentinels(el)
    const parsed = parseElementToInlineNodes(el)
    syncEmptyAttribute(el, parsed)
    onChangeRef.current(parsed)
  }, [])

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
          emitFromDom()
        }
      }
    }

    el.addEventListener('beforeinput', handleBeforeInput)
    return () => {
      el.removeEventListener('beforeinput', handleBeforeInput)
    }
  }, [multiline, emitFromDom])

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
    pruneObsoleteSentinels(el)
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

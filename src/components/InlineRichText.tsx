import {
  type ClipboardEvent,
  type FormEvent,
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from 'react'

import { type InlineNode, type RichTextValue, type TextInlineNode } from '@/domain/resume-schema'
import { useEditorActions } from '@/editor/EditorContext'
import {
  isRichTextEmpty,
  normalizeInlineNodes,
  parseElementToInlineNodes,
  renderInlineNodesToElement,
} from '@/rich-text/inline-dom'
import { linkifyInlineNodes, parseClipboardToInlineNodes } from '@/rich-text/paste-sanitize'
import { insertPastedNodesAtSelection } from '@/rich-text/selection-ops'

export type InlineRichTextTag = 'h1' | 'h2' | 'p' | 'div' | 'span' | 'li'

export interface InlineRichTextProps {
  as?: InlineRichTextTag
  value: RichTextValue
  revision?: number
  onChange?: (next: RichTextValue) => void
  multiline?: boolean
  className?: string
  ariaLabel: string
  dataField: string
  focusId?: string
  onActivate?: () => void
  readOnly?: boolean
}

function renderReadOnlyTextNode(node: TextInlineNode, key: number): ReactNode {
  return node.bold ? <b key={key}>{node.text}</b> : <Fragment key={key}>{node.text}</Fragment>
}

function renderReadOnlyNodes(nodes: InlineNode[]): ReactNode[] {
  return normalizeInlineNodes(nodes).map((node, index) => {
    if (node.type === 'break') {
      return <br key={index} />
    }
    if (node.type === 'text') {
      return renderReadOnlyTextNode(node, index)
    }
    return (
      <span key={index} className="resume-link-readonly">
        {node.children.map((child, childIdx) => renderReadOnlyTextNode(child, childIdx))}
      </span>
    )
  })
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

function syncEmptyAttribute(el: HTMLElement, nodes: RichTextValue): void {
  if (isRichTextEmpty(nodes)) {
    el.setAttribute('data-empty', 'true')
  } else {
    el.removeAttribute('data-empty')
  }
}

function readAndSyncDom(el: HTMLElement): RichTextValue {
  pruneObsoleteSentinels(el)
  const parsed = parseElementToInlineNodes(el)
  syncEmptyAttribute(el, parsed)
  return parsed
}

export function InlineRichText({
  as = 'span',
  value,
  revision = 0,
  onChange,
  multiline = false,
  className,
  ariaLabel,
  dataField,
  focusId,
  onActivate,
  readOnly = false,
}: InlineRichTextProps) {
  if (readOnly) {
    const ReadOnlyTag = as
    const isEmpty = isRichTextEmpty(value)
    return (
      <ReadOnlyTag
        className={className}
        data-field={dataField}
        data-empty={isEmpty ? 'true' : undefined}
      >
        {renderReadOnlyNodes(value)}
      </ReadOnlyTag>
    )
  }

  return (
    <EditableInlineRichText
      as={as}
      value={value}
      revision={revision}
      onChange={onChange}
      multiline={multiline}
      className={className}
      ariaLabel={ariaLabel}
      dataField={dataField}
      focusId={focusId}
      onActivate={onActivate}
    />
  )
}

function EditableInlineRichText({
  as = 'span',
  value,
  revision = 0,
  onChange,
  multiline = false,
  className,
  ariaLabel,
  dataField,
  focusId,
  onActivate,
}: Omit<InlineRichTextProps, 'readOnly'>) {
  const editor = useEditorActions()
  const elementRef = useRef<HTMLElement | null>(null)
  const isComposingRef = useRef(false)
  const onChangeRef = useRef(onChange)

  useLayoutEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  const emitFromDom = () => {
    const el = elementRef.current
    if (!el) return
    onChange?.(readAndSyncDom(el))
  }

  const onBeforeInputEmit = useEffectEvent(() => {
    emitFromDom()
  })

  const syncDomFromModel = useEffectEvent((el: HTMLElement) => {
    renderInlineNodesToElement(el, value)
    syncEmptyAttribute(el, value)
  })

  useEffect(() => {
    const el = elementRef.current
    if (!el || !editor) return
    return editor.registerField(el, () => {
      onChangeRef.current?.(readAndSyncDom(el))
    })
  }, [editor])

  // Only synchronize DOM from model on mount or when external revision increments.
  // Never overwrite DOM while the user is typing so caret position never jumps.
  useLayoutEffect(() => {
    const el = elementRef.current
    if (!el) return
    syncDomFromModel(el)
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
          onBeforeInputEmit()
        }
      }
    }

    el.addEventListener('beforeinput', handleBeforeInput)
    return () => {
      el.removeEventListener('beforeinput', handleBeforeInput)
    }
  }, [multiline])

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
    const el = elementRef.current
    if (!el) return

    // Cmd/Ctrl + B toggles bold on the current selection via shared editor command
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault()
      editor?.toggleBoldSelection()
      return
    }

    // Cmd/Ctrl + Z invokes text undo so Range-based mutations (bold/paste/link) revert cleanly
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      if (editor?.undoText()) {
        event.preventDefault()
      }
      return
    }

    if (event.key !== 'Enter') return

    // Do not intercept Enter while Chinese/Japanese/Korean IME is composing.
    const nativeEvent = event.nativeEvent as globalThis.KeyboardEvent
    if (isComposingRef.current || nativeEvent.isComposing || nativeEvent.keyCode === 229) {
      return
    }

    event.preventDefault()
    if (!multiline) return

    if (insertInlineBreakAtSelection(el)) {
      emitFromDom()
    }
  }

  const handlePaste = (event: ClipboardEvent<HTMLElement>) => {
    const el = elementRef.current
    if (!el) return

    const html = event.clipboardData?.getData('text/html') ?? ''
    const plain = event.clipboardData?.getData('text/plain') ?? ''
    event.preventDefault()
    if (!html && !plain) return

    const pastedNodes = parseClipboardToInlineNodes({ html, plain })
    if (pastedNodes.length === 0) return

    const selection = el.ownerDocument.getSelection()
    const currentRange =
      selection && selection.rangeCount > 0 && el.contains(selection.anchorNode)
        ? selection.getRangeAt(0)
        : null

    const nextRange = insertPastedNodesAtSelection(el, currentRange, pastedNodes, {
      fromHtml: Boolean(html),
    })
    if (nextRange) {
      editor?.rememberRange(nextRange)
    }
    emitFromDom()
  }

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    onActivate?.()
    const target = event.target as HTMLElement | null
    const anchor = target?.closest?.('a') as HTMLAnchorElement | null
    if (!anchor) return

    event.preventDefault()
    if (event.metaKey || event.ctrlKey) {
      const href = anchor.getAttribute('href')
      if (href) {
        editor?.openExternalUrl(href)
      }
    }
  }

  const handleBlur = () => {
    const el = elementRef.current
    if (!el) return
    pruneObsoleteSentinels(el)
    const parsed = parseElementToInlineNodes(el)
    const linkified = linkifyInlineNodes(parsed)

    if (JSON.stringify(linkified) !== JSON.stringify(parsed)) {
      renderInlineNodesToElement(el, linkified)
      syncEmptyAttribute(el, linkified)
      onChange?.(linkified)
      return
    }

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
      data-focus-id={focusId}
      className={className}
      onFocus={onActivate}
      onInput={handleInput}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onClick={handleClick}
      onCompositionStart={handleCompositionStart}
      onCompositionEnd={handleCompositionEnd}
      onBlur={handleBlur}
    />
  )
}

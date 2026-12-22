import {
  type InlineNode,
  type RichTextValue,
  type TextInlineNode,
  SAFE_LINK_PROTOCOL_RE,
} from '@/domain/resume-schema'

const BLOCK_TAG_NAMES = new Set(['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE'])

function isBoldWeight(weight: string): boolean {
  if (!weight) return false
  const normalized = weight.trim().toLowerCase()
  if (normalized === 'bold' || normalized === 'bolder') return true
  const numeric = Number.parseInt(normalized, 10)
  return Number.isFinite(numeric) && numeric >= 600
}

function isNormalWeight(weight: string): boolean {
  if (!weight) return false
  const normalized = weight.trim().toLowerCase()
  if (normalized === 'normal' || normalized === 'lighter') return true
  const numeric = Number.parseInt(normalized, 10)
  return Number.isFinite(numeric) && numeric < 600
}

function mergeTextNodes(nodes: TextInlineNode[]): TextInlineNode[] {
  const result: TextInlineNode[] = []
  for (const node of nodes) {
    if (!node.text) continue
    const bold = Boolean(node.bold)
    const prev = result[result.length - 1]
    if (prev && Boolean(prev.bold) === bold) {
      prev.text += node.text
    } else {
      result.push(bold ? { type: 'text', text: node.text, bold: true } : { type: 'text', text: node.text })
    }
  }
  return result
}

export function normalizeInlineNodes(nodes: InlineNode[]): RichTextValue {
  const normalized: RichTextValue = []

  for (const node of nodes) {
    if (node.type === 'break') {
      normalized.push({ type: 'break' })
      continue
    }

    if (node.type === 'text') {
      if (!node.text) continue
      const bold = Boolean(node.bold)
      const prev = normalized[normalized.length - 1]
      if (prev && prev.type === 'text' && Boolean(prev.bold) === bold) {
        prev.text += node.text
      } else {
        normalized.push(bold ? { type: 'text', text: node.text, bold: true } : { type: 'text', text: node.text })
      }
      continue
    }

    if (node.type === 'link') {
      const href = node.href.trim()
      const children = mergeTextNodes(node.children)
      if (children.length === 0) continue
      if (!SAFE_LINK_PROTOCOL_RE.test(href)) {
        for (const child of children) {
          const prev = normalized[normalized.length - 1]
          if (prev && prev.type === 'text' && Boolean(prev.bold) === Boolean(child.bold)) {
            prev.text += child.text
          } else {
            normalized.push(child)
          }
        }
        continue
      }
      normalized.push({
        type: 'link',
        href,
        children,
      })
    }
  }

  return normalized
}

export function isRichTextEmpty(nodes: RichTextValue): boolean {
  for (const node of nodes) {
    if (node.type === 'break') return false
    if (node.type === 'text' && node.text.length > 0) return false
    if (node.type === 'link' && node.children.some((child) => child.text.length > 0)) return false
  }
  return true
}

export function richTextToPlainText(nodes: RichTextValue): string {
  return nodes
    .map((node) => {
      if (node.type === 'break') return '\n'
      if (node.type === 'text') return node.text
      return node.children.map((child) => child.text).join('')
    })
    .join('')
}

function appendTextNode(doc: Document, parent: Node, node: TextInlineNode) {
  if (!node.text) return
  if (node.bold) {
    const b = doc.createElement('b')
    b.textContent = node.text
    parent.appendChild(b)
  } else {
    parent.appendChild(doc.createTextNode(node.text))
  }
}

export function renderInlineNodesToElement(element: HTMLElement, nodes: RichTextValue): void {
  const doc = element.ownerDocument
  element.textContent = ''

  const normalized = normalizeInlineNodes(nodes)
  for (const node of normalized) {
    if (node.type === 'break') {
      element.appendChild(doc.createElement('br'))
      continue
    }
    if (node.type === 'text') {
      appendTextNode(doc, element, node)
      continue
    }
    if (node.type === 'link') {
      const anchor = doc.createElement('a')
      anchor.href = node.href
      anchor.rel = 'noopener noreferrer'
      anchor.target = '_blank'
      for (const child of node.children) {
        appendTextNode(doc, anchor, child)
      }
      element.appendChild(anchor)
    }
  }

  // If the field ends with a <br>, browsers require a trailing sentinel <br>
  // so the trailing empty line is visibly rendered and focusable.
  if (normalized.length > 0 && normalized[normalized.length - 1]?.type === 'break') {
    const sentinel = doc.createElement('br')
    sentinel.setAttribute('data-sentinel', 'true')
    element.appendChild(sentinel)
  }
}

function pushTextWithNewlines(target: InlineNode[], rawText: string, bold: boolean, activeHref: string | null) {
  if (!rawText) return
  const parts = rawText.replace(/\r\n?/g, '\n').split('\n')
  parts.forEach((part, index) => {
    if (index > 0) {
      target.push({ type: 'break' })
    }
    if (!part) return
    const textNode: TextInlineNode = bold ? { type: 'text', text: part, bold: true } : { type: 'text', text: part }
    if (activeHref && SAFE_LINK_PROTOCOL_RE.test(activeHref)) {
      const prev = target[target.length - 1]
      if (prev && prev.type === 'link' && prev.href === activeHref) {
        prev.children.push(textNode)
      } else {
        target.push({ type: 'link', href: activeHref, children: [textNode] })
      }
    } else {
      target.push(textNode)
    }
  })
}

export function parseElementToInlineNodes(root: HTMLElement): RichTextValue {
  const rawNodes: InlineNode[] = []

  const walk = (node: Node, inheritedBold: boolean, activeHref: string | null) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent ?? ''
      pushTextWithNewlines(rawNodes, value, inheritedBold, activeHref)
      return
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return

    const el = node as HTMLElement
    const tag = el.tagName.toUpperCase()

    if (tag === 'BR') {
      if (el.getAttribute('data-sentinel') === 'true') {
        return
      }
      // A solitary browser-inserted <br> inside an otherwise empty contenteditable
      if (
        el.parentNode === root &&
        root.childNodes.length === 1 &&
        (root.textContent ?? '') === ''
      ) {
        return
      }
      rawNodes.push({ type: 'break' })
      return
    }

    let nextBold = inheritedBold
    if (tag === 'B' || tag === 'STRONG') {
      const inlineWeight = el.style?.fontWeight ?? ''
      nextBold = inlineWeight ? !isNormalWeight(inlineWeight) : true
    } else if (el.style?.fontWeight) {
      if (isBoldWeight(el.style.fontWeight)) {
        nextBold = true
      } else if (isNormalWeight(el.style.fontWeight)) {
        nextBold = false
      }
    }

    let nextHref = activeHref
    if (tag === 'A') {
      const candidate = (el.getAttribute('href') ?? '').trim()
      if (SAFE_LINK_PROTOCOL_RE.test(candidate)) {
        nextHref = candidate
      }
    }

    const isNestedBlock = el !== root && BLOCK_TAG_NAMES.has(tag)
    if (isNestedBlock && rawNodes.length > 0 && rawNodes[rawNodes.length - 1]?.type !== 'break') {
      rawNodes.push({ type: 'break' })
    }

    for (const child of Array.from(el.childNodes)) {
      walk(child, nextBold, nextHref)
    }
  }

  for (const child of Array.from(root.childNodes)) {
    walk(child, false, null)
  }

  return normalizeInlineNodes(rawNodes)
}

import { type InlineNode, type RichTextValue, type TextInlineNode } from '@/domain/resume-schema'
import { applyAnchorAttributes, normalizeLinkUrl } from '@/rich-text/url-utils'

const BLOCK_TAG_NAMES = new Set([
  'DIV',
  'P',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
])

/**
 * Resolves explicit inline boldness from an element's style or semantic tag.
 * Returns `true`/`false` when the element explicitly sets weight, or `null` to inherit.
 */
export function resolveElementBoldState(el: HTMLElement): boolean | null {
  const fw = (el.style?.fontWeight ?? '').trim().toLowerCase()
  if (fw) {
    if (fw === 'normal' || fw === 'lighter') return false
    if (fw === 'bold' || fw === 'bolder') return true
    const numeric = Number(fw)
    if (Number.isFinite(numeric)) {
      return numeric >= 600
    }
  }
  const tag = el.tagName.toUpperCase()
  if (tag === 'B' || tag === 'STRONG') return true
  return null
}

export function appendLinkTextNode(
  target: InlineNode[],
  href: string,
  textNode: TextInlineNode,
): void {
  const prev = target[target.length - 1]
  if (prev && prev.type === 'link' && prev.href === href) {
    prev.children.push(textNode)
  } else {
    target.push({ type: 'link', href, children: [textNode] })
  }
}

function appendMergedText<T extends InlineNode>(target: T[], node: TextInlineNode): void {
  if (!node.text) return
  const bold = Boolean(node.bold)
  const prev = target[target.length - 1]
  if (prev && prev.type === 'text' && Boolean(prev.bold) === bold) {
    prev.text += node.text
    return
  }
  const normalized: TextInlineNode = bold
    ? { type: 'text', text: node.text, bold: true }
    : { type: 'text', text: node.text }
  target.push(normalized as T)
}

export function normalizeInlineNodes(nodes: InlineNode[]): RichTextValue {
  const normalized: RichTextValue = []

  for (const node of nodes) {
    if (node.type === 'break') {
      normalized.push({ type: 'break' })
      continue
    }

    if (node.type === 'text') {
      appendMergedText(normalized, node)
      continue
    }

    if (node.type === 'link') {
      const href = normalizeLinkUrl(node.href, { allowBareDomain: false })
      const children: TextInlineNode[] = []
      for (const child of node.children) {
        appendMergedText(children, child)
      }
      if (children.length === 0) continue
      if (!href) {
        for (const child of children) {
          appendMergedText(normalized, child)
        }
        continue
      }
      normalized.push({ type: 'link', href, children })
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
      if (node.type === 'break') return ' '
      if (node.type === 'text') return node.text
      return node.children.map((child) => child.text).join('')
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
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

export function renderInlineNodesToFragment(doc: Document, nodes: RichTextValue): DocumentFragment {
  const fragment = doc.createDocumentFragment()
  const normalized = normalizeInlineNodes(nodes)

  for (const node of normalized) {
    if (node.type === 'break') {
      fragment.appendChild(doc.createElement('br'))
      continue
    }
    if (node.type === 'text') {
      appendTextNode(doc, fragment, node)
      continue
    }
    if (node.type === 'link') {
      const anchor = doc.createElement('a')
      applyAnchorAttributes(anchor, node.href)
      for (const child of node.children) {
        appendTextNode(doc, anchor, child)
      }
      fragment.appendChild(anchor)
    }
  }

  return fragment
}

export function renderInlineNodesToElement(element: HTMLElement, nodes: RichTextValue): void {
  const doc = element.ownerDocument
  element.textContent = ''

  const normalized = normalizeInlineNodes(nodes)
  element.appendChild(renderInlineNodesToFragment(doc, normalized))

  if (normalized.length > 0 && normalized[normalized.length - 1]?.type === 'break') {
    const sentinel = doc.createElement('br')
    sentinel.setAttribute('data-sentinel', 'true')
    element.appendChild(sentinel)
  }
}

function pushTextWithNewlines(
  target: InlineNode[],
  rawText: string,
  bold: boolean,
  activeHref: string | null,
) {
  if (!rawText) return
  const parts = rawText.replace(/\r\n?/g, '\n').split('\n')
  parts.forEach((part, index) => {
    if (index > 0) {
      target.push({ type: 'break' })
    }
    if (!part) return
    const textNode: TextInlineNode = bold
      ? { type: 'text', text: part, bold: true }
      : { type: 'text', text: part }
    if (activeHref && normalizeLinkUrl(activeHref, { allowBareDomain: false })) {
      appendLinkTextNode(target, activeHref, textNode)
    } else {
      target.push(textNode)
    }
  })
}

export function parseElementToInlineNodes(root: HTMLElement): RichTextValue {
  const rawNodes: InlineNode[] = []

  const walk = (node: Node, inheritedBold: boolean, activeHref: string | null) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushTextWithNewlines(rawNodes, node.textContent ?? '', inheritedBold, activeHref)
      return
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return

    const el = node as HTMLElement
    const tag = el.tagName.toUpperCase()

    if (tag === 'BR') {
      if (el.getAttribute('data-sentinel') === 'true') {
        return
      }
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

    const explicitBold = resolveElementBoldState(el)
    const nextBold = explicitBold ?? inheritedBold
    let nextHref = activeHref
    if (tag === 'A') {
      const candidate = normalizeLinkUrl(el.getAttribute('href'), { allowBareDomain: false })
      if (candidate) {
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

import {
  type InlineNode,
  type RichTextValue,
  type TextInlineNode,
} from '@/domain/resume-schema'
import { normalizeInlineNodes } from '@/rich-text/inline-dom'
import { normalizeLinkUrl, splitTextWithUrls } from '@/rich-text/url-utils'

const PASTE_SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'MATH',
  'META',
  'LINK',
  'HEAD',
  'TITLE',
])

const PASTE_BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'TR',
  'BLOCKQUOTE',
  'PRE',
  'SECTION',
  'ARTICLE',
])

function resolvePasteBold(el: HTMLElement, inheritedBold: boolean): boolean {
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
  return inheritedBold
}

function makeTextNode(text: string, bold: boolean): TextInlineNode {
  return bold ? { type: 'text', text, bold: true } : { type: 'text', text }
}

function pushTextOrLink(
  target: InlineNode[],
  text: string,
  bold: boolean,
  href: string | null,
): void {
  if (!text) return
  if (href) {
    const child = makeTextNode(text, bold)
    const prev = target[target.length - 1]
    if (prev && prev.type === 'link' && prev.href === href) {
      prev.children.push(child)
    } else {
      target.push({ type: 'link', href, children: [child] })
    }
    return
  }

  const parts = splitTextWithUrls(text)
  if (parts.length === 0) {
    target.push(makeTextNode(text, bold))
    return
  }

  for (const part of parts) {
    if (part.href) {
      target.push({
        type: 'link',
        href: part.href,
        children: [makeTextNode(part.text, bold)],
      })
    } else if (part.text) {
      target.push(makeTextNode(part.text, bold))
    }
  }
}

export function linkifyInlineNodes(nodes: RichTextValue): RichTextValue {
  const result: InlineNode[] = []

  for (const node of nodes) {
    if (node.type === 'break') {
      result.push({ type: 'break' })
      continue
    }

    if (node.type === 'text') {
      pushTextOrLink(result, node.text, Boolean(node.bold), null)
      continue
    }

    const safeHref = normalizeLinkUrl(node.href, { allowBareDomain: false })
    if (!safeHref) {
      for (const child of node.children) {
        pushTextOrLink(result, child.text, Boolean(child.bold), null)
      }
      continue
    }

    result.push({
      type: 'link',
      href: safeHref,
      children: node.children,
    })
  }

  return normalizeInlineNodes(result)
}

export function parseClipboardToInlineNodes(input: {
  html?: string
  plain?: string
}): RichTextValue {
  const html = input.html ?? ''
  const plain = input.plain ?? ''
  const nodes: InlineNode[] = []
  let needBreak = false
  let hasContent = false

  const emitText = (text: string, bold: boolean, href: string | null) => {
    if (!text) return
    if (needBreak && hasContent) {
      nodes.push({ type: 'break' })
    }
    needBreak = false
    pushTextOrLink(nodes, text, bold, href)
    hasContent = true
  }

  const emitBreak = () => {
    nodes.push({ type: 'break' })
    needBreak = false
    hasContent = true
  }

  if (html) {
    const parser = new DOMParser()
    const doc = parser.parseFromString(html, 'text/html')

    const walk = (
      node: Node,
      inheritedBold: boolean,
      preserveWs: boolean,
      activeHref: string | null,
    ) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const raw = node.textContent ?? ''
        if (!raw) return
        if (preserveWs) {
          const lines = raw.split(/\r\n|\r|\n/)
          lines.forEach((line, index) => {
            if (index > 0) emitBreak()
            if (line) emitText(line, inheritedBold, activeHref)
          })
          return
        }

        const collapsed = raw.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ')
        if (!collapsed.trim()) {
          const prev = nodes[nodes.length - 1]
          const prevEndsWithSpace =
            prev?.type === 'text'
              ? prev.text.endsWith(' ')
              : prev?.type === 'link'
                ? (prev.children[prev.children.length - 1]?.text.endsWith(' ') ?? false)
                : false
          if (hasContent && !needBreak && prev && prev.type !== 'break' && !prevEndsWithSpace) {
            emitText(' ', inheritedBold, activeHref)
          }
          return
        }

        const prev = nodes[nodes.length - 1]
        const text =
          !hasContent || needBreak || prev?.type === 'break'
            ? collapsed.replace(/^ +/, '')
            : collapsed
        emitText(text, inheritedBold, activeHref)
        return
      }

      if (node.nodeType !== Node.ELEMENT_NODE) return

      const el = node as HTMLElement
      const tag = el.tagName.toUpperCase()
      if (PASTE_SKIP_TAGS.has(tag)) return

      if (tag === 'BR') {
        const isTrailingBlockBr =
          !el.nextSibling &&
          el.parentElement !== null &&
          PASTE_BLOCK_TAGS.has(el.parentElement.tagName.toUpperCase()) &&
          (el.parentElement.textContent ?? '').trim().length > 0
        if (!isTrailingBlockBr) {
          emitBreak()
        }
        return
      }

      const nextBold = resolvePasteBold(el, inheritedBold)
      const nextHref =
        tag === 'A'
          ? (normalizeLinkUrl(el.getAttribute('href'), { allowBareDomain: false }) ?? activeHref)
          : activeHref

      const ws = (el.style?.whiteSpace ?? '').toLowerCase()
      const nextPreserveWs =
        preserveWs || tag === 'PRE' || ws === 'pre' || ws === 'pre-wrap' || ws === 'pre-line'

      const isBlock = PASTE_BLOCK_TAGS.has(tag)
      if (isBlock && hasContent) {
        needBreak = true
      }

      for (const child of Array.from(el.childNodes)) {
        walk(child, nextBold, nextPreserveWs, nextHref)
      }

      if (isBlock && hasContent) {
        needBreak = true
      }
    }

    for (const child of Array.from(doc.body.childNodes)) {
      walk(child, false, false, null)
    }

    // Trim trailing whitespace-only text nodes
    while (nodes.length > 0) {
      const last = nodes[nodes.length - 1]
      if (last?.type === 'text' && !last.text.trim()) {
        nodes.pop()
      } else {
        break
      }
    }
    const last = nodes[nodes.length - 1]
    if (last?.type === 'text') {
      last.text = last.text.replace(/ +$/, '')
    }
  }

  if (nodes.length === 0 && plain) {
    const lines = plain.split(/\r\n|\r|\n/)
    lines.forEach((line, index) => {
      if (index > 0) emitBreak()
      if (line) emitText(line, false, null)
    })
  }

  return normalizeInlineNodes(nodes)
}

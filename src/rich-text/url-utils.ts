export interface UrlTextPart {
  text: string
  href: string | null
}

const BARE_URL_RE = /https?:\/\/[^\s<>"'，。；、！？：（）【】《》「」『』“”‘’]+/gi
// oxlint-disable-next-line no-control-regex
const INVALID_URL_CHARS_RE = /[\s\x00-\x1f<>"]/
const MAILTO_VALID_RE = /^mailto:[^\s<>"]+@[^\s<>"]+\.[^\s<>"]+$/i
const BARE_EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/i
const BARE_DOMAIN_RE =
  /^(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:[/?#:][^\s<>"]*)?$/i

export function formatLinkTitle(href: string): string {
  return `⌘/Ctrl + 点击打开链接：${href}`
}

export function applyAnchorAttributes(anchor: HTMLAnchorElement, href: string): void {
  anchor.setAttribute('href', href)
  anchor.setAttribute('target', '_blank')
  anchor.setAttribute('rel', 'noopener noreferrer')
  anchor.setAttribute('title', formatLinkTitle(href))
}

export function normalizeLinkUrl(
  raw: string | null | undefined,
  options?: { allowBareDomain?: boolean },
): string | null {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed || INVALID_URL_CHARS_RE.test(trimmed)) return null

  if (/^mailto:/i.test(trimmed)) {
    return MAILTO_VALID_RE.test(trimmed) ? trimmed : null
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.hostname) {
        return trimmed
      }
      return null
    } catch {
      return null
    }
  }

  if (options?.allowBareDomain) {
    if (BARE_EMAIL_RE.test(trimmed)) {
      return `mailto:${trimmed}`
    }
    if (BARE_DOMAIN_RE.test(trimmed)) {
      try {
        const candidate = `https://${trimmed}`
        const parsed = new URL(candidate)
        return parsed.hostname ? candidate : null
      } catch {
        return null
      }
    }
  }

  return null
}

function countChar(source: string, char: string): number {
  let count = 0
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === char) count += 1
  }
  return count
}

export function splitTextWithUrls(text: string): UrlTextPart[] {
  const parts: UrlTextPart[] = []
  let lastIndex = 0
  BARE_URL_RE.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = BARE_URL_RE.exec(text)) !== null) {
    let url = match[0]

    while (/[.,;:!?)\]]$/.test(url)) {
      if (url.endsWith(')') && countChar(url, '(') >= countChar(url, ')')) {
        break
      }
      if (url.endsWith(']') && countChar(url, '[') >= countChar(url, ']')) {
        break
      }
      url = url.slice(0, -1)
    }

    const validHref = normalizeLinkUrl(url, { allowBareDomain: false })
    if (!validHref) continue

    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), href: null })
    }
    parts.push({ text: url, href: validHref })
    lastIndex = match.index + url.length
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), href: null })
  }

  return parts
}

import { type RichTextValue } from '@/domain/resume-schema'
import {
  renderInlineNodesToFragment,
  resolveElementBoldState,
} from '@/rich-text/inline-dom'
import { applyAnchorAttributes, normalizeLinkUrl } from '@/rich-text/url-utils'

export interface LinkSelectionInfo {
  field: HTMLElement
  range: Range
  existingLink: HTMLAnchorElement | null
  originalText: string
  initialUrl: string
}

export interface ToggleBoldResult {
  changed: boolean
  range: Range | null
}

function isBoldElement(el: HTMLElement): boolean {
  return resolveElementBoldState(el) === true
}

function isAnchorElement(el: HTMLElement): el is HTMLAnchorElement {
  return el.tagName.toUpperCase() === 'A'
}

function findMatchingAncestor<T extends HTMLElement = HTMLElement>(
  node: Node | null,
  field: HTMLElement,
  predicate: (el: HTMLElement) => boolean,
): T | null {
  let current: HTMLElement | null =
    node?.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : (node?.parentElement ?? null)
  while (current && current !== field) {
    if (predicate(current)) return current as T
    current = current.parentElement
  }
  return null
}

function fragmentHasContent(fragment: DocumentFragment): boolean {
  return fragment.textContent.length > 0 || fragment.querySelector('br') !== null
}

function elementIsEmpty(el: HTMLElement): boolean {
  return el.textContent.length === 0 && el.querySelector('br') === null
}

function exitAncestors(
  field: HTMLElement,
  range: Range,
  predicate: (el: HTMLElement) => boolean,
  onlyIfBoundaryOrEmpty: boolean,
): void {
  const doc = field.ownerDocument
  let ancestor = findMatchingAncestor(range.startContainer, field, predicate)

  while (ancestor) {
    const before = doc.createRange()
    before.setStart(ancestor, 0)
    before.setEnd(range.startContainer, range.startOffset)
    const headHasContent = fragmentHasContent(before.cloneContents())

    const after = doc.createRange()
    after.setStart(range.startContainer, range.startOffset)
    after.setEnd(ancestor, ancestor.childNodes.length)
    const tailHasContent = fragmentHasContent(after.cloneContents())

    const emptyNow = elementIsEmpty(ancestor)

    // Strictly inside the middle of the ancestor: keep formatting unless forced to split
    if (onlyIfBoundaryOrEmpty && !emptyNow && headHasContent && tailHasContent) {
      break
    }

    // Caret at the start boundary (nothing before caret, content after): jump before ancestor
    if (!headHasContent && tailHasContent) {
      range.setStartBefore(ancestor)
      range.collapse(true)
    } else {
      const tail = after.extractContents()
      if (fragmentHasContent(tail)) {
        const rightClone = ancestor.cloneNode(false) as HTMLElement
        rightClone.appendChild(tail)
        ancestor.after(rightClone)
      }

      if (elementIsEmpty(ancestor)) {
        range.setStartBefore(ancestor)
        range.collapse(true)
        ancestor.remove()
      } else {
        range.setStartAfter(ancestor)
        range.collapse(true)
      }
    }

    const nextAncestor = findMatchingAncestor(range.startContainer, field, predicate)
    if (nextAncestor === ancestor) break
    ancestor = nextAncestor
  }
}

function cleanupEmptyInlineTags(field: HTMLElement): void {
  for (const el of Array.from(field.querySelectorAll('a, b, strong'))) {
    if ((el.textContent ?? '').length === 0 && el.querySelector('br') === null) {
      el.remove()
    }
  }
}

function setCaretAfterNode(node: Node): Range | null {
  const doc = node.ownerDocument
  const selection = doc?.getSelection()
  if (!doc || !selection) return null
  const range = doc.createRange()
  range.setStartAfter(node)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
  return range.cloneRange()
}

function unwrapTagsInFragment(fragment: DocumentFragment, selector: string): void {
  for (const el of Array.from(fragment.querySelectorAll(selector)).reverse()) {
    el.replaceWith(...Array.from(el.childNodes))
  }
}

function isRangeFullyBold(field: HTMLElement, range: Range): boolean {
  if (range.collapsed) {
    return findMatchingAncestor(range.startContainer, field, isBoldElement) !== null
  }

  if (findMatchingAncestor(range.commonAncestorContainer, field, isBoldElement) !== null) {
    return true
  }

  const fragment = range.cloneContents()
  const doc = field.ownerDocument
  const walker = doc.createTreeWalker(fragment, NodeFilter.SHOW_TEXT)
  let sawText = false
  let current: Node | null
  while ((current = walker.nextNode())) {
    if (!(current.nodeValue ?? '').length) continue
    sawText = true
    let parent = current.parentElement
    let insideBold = false
    while (parent) {
      if (isBoldElement(parent)) {
        insideBold = true
        break
      }
      parent = parent.parentElement
    }
    if (!insideBold) return false
  }

  return sawText
}

function createRangeFromTextOffsets(
  root: HTMLElement,
  startOffset: number,
  endOffset: number,
): Range | null {
  const doc = root.ownerDocument
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let currentOffset = 0
  let startNode: Node | null = null
  let startNodeOffset = 0
  let endNode: Node | null = null
  let endNodeOffset = 0

  let node: Node | null
  while ((node = walker.nextNode())) {
    const len = (node.nodeValue ?? '').length
    if (!startNode && currentOffset + len >= startOffset) {
      startNode = node
      startNodeOffset = Math.max(0, startOffset - currentOffset)
    }
    if (startNode && currentOffset + len >= endOffset) {
      endNode = node
      endNodeOffset = Math.max(0, endOffset - currentOffset)
      break
    }
    currentOffset += len
  }

  if (!startNode || !endNode) return null
  const range = doc.createRange()
  range.setStart(startNode, startNodeOffset)
  range.setEnd(endNode, endNodeOffset)
  return range
}

export function toggleBoldInField(field: HTMLElement, inputRange: Range): ToggleBoldResult {
  if (!field.contains(inputRange.startContainer) || !field.contains(inputRange.endContainer)) {
    return { changed: false, range: null }
  }
  if (inputRange.collapsed) {
    return { changed: false, range: null }
  }

  const doc = field.ownerDocument
  const selection = doc.getSelection()
  const range = inputRange.cloneRange()
  const currentlyBold = isRangeFullyBold(field, range)

  const extracted = range.extractContents()
  unwrapTagsInFragment(extracted, 'b, strong')

  exitAncestors(field, range, isBoldElement, false)

  const insertedNodes: Node[] = []
  if (currentlyBold) {
    const children = Array.from(extracted.childNodes)
    insertedNodes.push(...children)
    range.insertNode(extracted)
  } else {
    const wrapped = doc.createDocumentFragment()
    for (const child of Array.from(extracted.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE && isAnchorElement(child as HTMLElement)) {
        const anchor = child as HTMLAnchorElement
        const bold = doc.createElement('b')
        while (anchor.firstChild) {
          bold.appendChild(anchor.firstChild)
        }
        anchor.appendChild(bold)
        wrapped.appendChild(anchor)
        insertedNodes.push(anchor)
      } else if (
        child.nodeType === Node.ELEMENT_NODE &&
        (child as HTMLElement).tagName.toUpperCase() === 'BR'
      ) {
        wrapped.appendChild(child)
        insertedNodes.push(child)
      } else {
        const bold = doc.createElement('b')
        bold.appendChild(child)
        wrapped.appendChild(bold)
        insertedNodes.push(bold)
      }
    }
    range.insertNode(wrapped)
  }

  cleanupEmptyInlineTags(field)

  const firstInserted = insertedNodes.find((n) => field.contains(n))
  const lastInserted = [...insertedNodes].reverse().find((n) => field.contains(n))

  let selectionOffsets: { start: number; end: number } | null = null
  if (selection && firstInserted && lastInserted) {
    const preRange = doc.createRange()
    preRange.selectNodeContents(field)
    preRange.setEndBefore(firstInserted)
    const start = preRange.toString().length

    const selectedRange = doc.createRange()
    selectedRange.setStartBefore(firstInserted)
    selectedRange.setEndAfter(lastInserted)
    const end = start + selectedRange.toString().length
    selectionOffsets = { start, end }
  }

  field.normalize()

  if (selection && selectionOffsets) {
    const restored = createRangeFromTextOffsets(field, selectionOffsets.start, selectionOffsets.end)
    if (restored) {
      selection.removeAllRanges()
      selection.addRange(restored)
      return { changed: true, range: restored.cloneRange() }
    }
  }

  return { changed: true, range: null }
}

export function insertPastedNodesAtSelection(
  field: HTMLElement,
  inputRange: Range | null,
  nodes: RichTextValue,
  options: { fromHtml: boolean },
): Range | null {
  const doc = field.ownerDocument
  const range =
    inputRange && field.contains(inputRange.startContainer)
      ? inputRange.cloneRange()
      : (() => {
          const fallback = doc.createRange()
          fallback.selectNodeContents(field)
          fallback.collapse(false)
          return fallback
        })()

  const fragment = renderInlineNodesToFragment(doc, nodes)
  if (fragment.childNodes.length === 0) return null

  const hasLinks = fragment.querySelector('a') !== null

  range.deleteContents()
  exitAncestors(field, range, isBoldElement, !options.fromHtml)
  exitAncestors(field, range, isAnchorElement, !hasLinks)

  const lastNode = fragment.lastChild
  range.insertNode(fragment)
  cleanupEmptyInlineTags(field)

  if (lastNode && field.contains(lastNode)) {
    return setCaretAfterNode(lastNode)
  }
  return null
}

export function inspectLinkAtSelection(
  field: HTMLElement,
  inputRange: Range,
): LinkSelectionInfo {
  const range = inputRange.cloneRange()
  let existingLink = findMatchingAncestor<HTMLAnchorElement>(
    range.commonAncestorContainer,
    field,
    isAnchorElement,
  )
  if (!existingLink) {
    const startLink = findMatchingAncestor<HTMLAnchorElement>(
      range.startContainer,
      field,
      isAnchorElement,
    )
    const endLink = findMatchingAncestor<HTMLAnchorElement>(
      range.endContainer,
      field,
      isAnchorElement,
    )
    if (startLink && startLink === endLink) {
      existingLink = startLink
    }
  }
  if (!existingLink && !range.collapsed) {
    const anchors = Array.from(field.querySelectorAll('a')).filter((a) => range.intersectsNode(a))
    if (anchors.length === 1 && anchors[0]!.textContent.trim() === range.toString().trim()) {
      existingLink = anchors[0]!
    }
  }

  const originalText = existingLink ? (existingLink.textContent ?? '') : range.toString()
  const initialUrl = existingLink
    ? (existingLink.getAttribute('href') ?? '')
    : (normalizeLinkUrl(originalText, { allowBareDomain: false }) ?? '')

  return {
    field,
    range,
    existingLink,
    originalText,
    initialUrl,
  }
}

export function applyLinkAtSelection(
  info: LinkSelectionInfo,
  displayText: string,
  normalizedHref: string,
): Range | null {
  const { field, existingLink, originalText } = info
  const doc = field.ownerDocument

  if (existingLink && field.contains(existingLink)) {
    applyAnchorAttributes(existingLink, normalizedHref)
    if (displayText !== originalText) {
      existingLink.textContent = displayText || normalizedHref
    }
    return setCaretAfterNode(existingLink)
  }

  const range = info.range.cloneRange()
  const anchor = doc.createElement('a')
  applyAnchorAttributes(anchor, normalizedHref)

  if (!range.collapsed && displayText === originalText) {
    const frag = range.extractContents()
    unwrapTagsInFragment(frag, 'a')
    anchor.appendChild(frag)
  } else {
    range.deleteContents()
    anchor.textContent = displayText || normalizedHref
  }

  exitAncestors(field, range, isAnchorElement, false)
  range.insertNode(anchor)
  cleanupEmptyInlineTags(field)

  return setCaretAfterNode(anchor)
}

export function removeLinkElement(
  field: HTMLElement,
  existingLink: HTMLAnchorElement,
): Range | null {
  if (!field.contains(existingLink)) return null
  const lastChild = existingLink.lastChild
  existingLink.replaceWith(...Array.from(existingLink.childNodes))
  if (lastChild && field.contains(lastChild)) {
    return setCaretAfterNode(lastChild)
  }
  return null
}

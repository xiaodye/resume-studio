import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  type LinkSelectionInfo,
  applyLinkAtSelection,
  inspectLinkAtSelection,
  removeLinkElement,
  toggleBoldInField,
} from '@/rich-text/selection-ops'
import { normalizeLinkUrl } from '@/rich-text/url-utils'

export interface LinkModalState {
  isOpen: boolean
  isEditing: boolean
  text: string
  url: string
  error: string | null
}

/**
 * Stable editor command & DOM registry context.
 * Separated from transient modal/toast UI state so typing in modals never re-renders paper fields.
 */
export interface EditorActionsContextValue {
  registerField: (element: HTMLElement, syncFromDom: () => void) => () => void
  rememberRange: (range: Range | null) => void
  toggleBoldSelection: () => void
  undoText: () => boolean
  openLinkModal: () => void
  closeLinkModal: () => void
  updateLinkModalDraft: (patch: { text?: string; url?: string }) => void
  submitLinkModal: () => void
  removeActiveLink: () => void
  openExternalUrl: (href: string) => void
}

export interface EditorUiStateContextValue {
  linkModalState: LinkModalState
  feedbackMessage: string | null
}

const EditorActionsContext = createContext<EditorActionsContextValue | null>(null)
const EditorUiStateContext = createContext<EditorUiStateContextValue | null>(null)

function findClosestEditable(node: Node | null, paperRoot: HTMLElement | null): HTMLElement | null {
  if (!node || !paperRoot) return null
  const startEl =
    node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement
  const editable = startEl?.closest?.('[contenteditable="true"]') as HTMLElement | null
  if (!editable || !paperRoot.contains(editable)) return null
  return editable
}

function defaultOpenExternalUrl(url: string): void {
  if (typeof window === 'undefined') return
  window.open(url, '_blank', 'noopener,noreferrer')
}

export interface EditorProviderProps {
  children: ReactNode
  onUndoText: () => boolean
  onOpenExternalUrl?: (url: string) => void
}

const CLOSED_LINK_MODAL: LinkModalState = {
  isOpen: false,
  isEditing: false,
  text: '',
  url: '',
  error: null,
}

export function EditorProvider({
  children,
  onUndoText,
  onOpenExternalUrl,
}: EditorProviderProps) {
  const fieldSyncMapRef = useRef(new WeakMap<HTMLElement, () => void>())
  const lastRangeRef = useRef<Range | null>(null)
  const pendingLinkInfoRef = useRef<LinkSelectionInfo | null>(null)
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [linkModalState, setLinkModalState] = useState<LinkModalState>(CLOSED_LINK_MODAL)
  const linkModalStateRef = useRef(linkModalState)
  linkModalStateRef.current = linkModalState

  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)

  const showFeedback = useCallback((message: string) => {
    setFeedbackMessage(message)
    if (feedbackTimerRef.current !== null) {
      clearTimeout(feedbackTimerRef.current)
    }
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMessage(null)
    }, 3200)
  }, [])

  useEffect(() => {
    const handleSelectionChange = () => {
      const paperRoot = document.getElementById('resume')
      const selection = window.getSelection()
      if (!paperRoot || !selection || selection.rangeCount === 0) return
      const range = selection.getRangeAt(0)
      if (paperRoot.contains(range.startContainer) && paperRoot.contains(range.endContainer)) {
        lastRangeRef.current = range.cloneRange()
      }
    }

    document.addEventListener('selectionchange', handleSelectionChange)
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange)
      if (feedbackTimerRef.current !== null) {
        clearTimeout(feedbackTimerRef.current)
      }
    }
  }, [])

  const registerField = useCallback((element: HTMLElement, syncFromDom: () => void) => {
    fieldSyncMapRef.current.set(element, syncFromDom)
    return () => {
      fieldSyncMapRef.current.delete(element)
    }
  }, [])

  const rememberRange = useCallback((range: Range | null) => {
    if (range) {
      lastRangeRef.current = range.cloneRange()
    }
  }, [])

  const getActiveRange = useCallback((): { field: HTMLElement; range: Range } | null => {
    const paperRoot = document.getElementById('resume')
    if (!paperRoot) return null

    const selection = window.getSelection()
    let range: Range | null = null
    if (
      selection &&
      selection.rangeCount > 0 &&
      paperRoot.contains(selection.anchorNode) &&
      paperRoot.contains(selection.focusNode)
    ) {
      range = selection.getRangeAt(0).cloneRange()
    } else if (
      lastRangeRef.current &&
      paperRoot.contains(lastRangeRef.current.startContainer) &&
      paperRoot.contains(lastRangeRef.current.endContainer)
    ) {
      range = lastRangeRef.current.cloneRange()
    }

    if (!range) return null

    const startField = findClosestEditable(range.startContainer, paperRoot)
    const endField = findClosestEditable(range.endContainer, paperRoot)
    if (!startField || startField !== endField) return null

    return { field: startField, range }
  }, [])

  const toggleBoldSelection = useCallback(() => {
    const active = getActiveRange()
    if (!active || active.range.collapsed) {
      showFeedback('请先在简历中选中要加粗的文字')
      return
    }
    const result = toggleBoldInField(active.field, active.range)
    if (result.range) {
      lastRangeRef.current = result.range
    }
    if (result.changed) {
      fieldSyncMapRef.current.get(active.field)?.()
    }
  }, [getActiveRange, showFeedback])

  const openLinkModal = useCallback(() => {
    const active = getActiveRange()
    if (!active) {
      showFeedback('请先在简历中点击位置或选中要添加链接的文字')
      return
    }
    const info = inspectLinkAtSelection(active.field, active.range)
    pendingLinkInfoRef.current = info
    setLinkModalState({
      isOpen: true,
      isEditing: info.existingLink !== null,
      text: info.originalText,
      url: info.initialUrl,
      error: null,
    })
  }, [getActiveRange, showFeedback])

  const closeLinkModal = useCallback(() => {
    pendingLinkInfoRef.current = null
    setLinkModalState(CLOSED_LINK_MODAL)
  }, [])

  const updateLinkModalDraft = useCallback((patch: { text?: string; url?: string }) => {
    setLinkModalState((prev) => ({
      ...prev,
      text: patch.text ?? prev.text,
      url: patch.url ?? prev.url,
      error: patch.url !== undefined ? null : prev.error,
    }))
  }, [])

  const removeActiveLink = useCallback(() => {
    const info = pendingLinkInfoRef.current
    if (!info?.existingLink) {
      closeLinkModal()
      return
    }
    const nextRange = removeLinkElement(info.field, info.existingLink)
    if (nextRange) {
      lastRangeRef.current = nextRange
    }
    fieldSyncMapRef.current.get(info.field)?.()
    closeLinkModal()
    showFeedback('已取消链接')
  }, [closeLinkModal, showFeedback])

  const submitLinkModal = useCallback(() => {
    const info = pendingLinkInfoRef.current
    if (!info) {
      closeLinkModal()
      return
    }

    const currentDraft = linkModalStateRef.current
    const trimmedUrl = currentDraft.url.trim()
    const trimmedText = currentDraft.text.trim()

    if (info.existingLink && !trimmedUrl) {
      removeActiveLink()
      return
    }

    const normalizedHref = normalizeLinkUrl(trimmedUrl, { allowBareDomain: true })
    if (!normalizedHref) {
      setLinkModalState((prev) => ({
        ...prev,
        error: '请输入有效的网址（如 https://github.com/... 或 github.com/...）或邮箱',
      }))
      return
    }

    const nextRange = applyLinkAtSelection(info, trimmedText, normalizedHref)
    if (nextRange) {
      lastRangeRef.current = nextRange
    }
    fieldSyncMapRef.current.get(info.field)?.()
    closeLinkModal()
    showFeedback(info.existingLink ? '链接已更新' : '链接已添加')
  }, [closeLinkModal, removeActiveLink, showFeedback])

  const openExternalUrl = useCallback(
    (href: string) => {
      const safe = normalizeLinkUrl(href, { allowBareDomain: false })
      if (!safe) return
      const opener = onOpenExternalUrl ?? defaultOpenExternalUrl
      opener(safe)
    },
    [onOpenExternalUrl],
  )

  const actionsValue = useMemo<EditorActionsContextValue>(
    () => ({
      registerField,
      rememberRange,
      toggleBoldSelection,
      undoText: onUndoText,
      openLinkModal,
      closeLinkModal,
      updateLinkModalDraft,
      submitLinkModal,
      removeActiveLink,
      openExternalUrl,
    }),
    [
      registerField,
      rememberRange,
      toggleBoldSelection,
      onUndoText,
      openLinkModal,
      closeLinkModal,
      updateLinkModalDraft,
      submitLinkModal,
      removeActiveLink,
      openExternalUrl,
    ],
  )

  const uiStateValue = useMemo<EditorUiStateContextValue>(
    () => ({
      linkModalState,
      feedbackMessage,
    }),
    [linkModalState, feedbackMessage],
  )

  return (
    <EditorActionsContext.Provider value={actionsValue}>
      <EditorUiStateContext.Provider value={uiStateValue}>
        {children}
      </EditorUiStateContext.Provider>
    </EditorActionsContext.Provider>
  )
}

export function useEditorActions(): EditorActionsContextValue | null {
  return useContext(EditorActionsContext)
}

export function useEditorUiState(): EditorUiStateContextValue | null {
  return useContext(EditorUiStateContext)
}

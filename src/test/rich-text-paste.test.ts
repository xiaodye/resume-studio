import { describe, expect, it } from 'vitest'

import { richTextValueSchema } from '@/domain/resume-schema'
import { linkifyInlineNodes, parseClipboardToInlineNodes } from '@/rich-text/paste-sanitize'
import { normalizeLinkUrl, splitTextWithUrls } from '@/rich-text/url-utils'

describe('URL normalization and bare URL splitting', () => {
  it('normalizes valid http/https/mailto URLs and rejects dangerous protocols', () => {
    expect(normalizeLinkUrl('https://github.com/user/repo')).toBe('https://github.com/user/repo')
    expect(normalizeLinkUrl('http://example.com/test?a=1')).toBe('http://example.com/test?a=1')
    expect(normalizeLinkUrl('mailto:lin.mu@example.com')).toBe('mailto:lin.mu@example.com')

    expect(normalizeLinkUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeLinkUrl('javascript:alert(1)', { allowBareDomain: true })).toBeNull()
    expect(normalizeLinkUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
    expect(normalizeLinkUrl('data:text/html,hi', { allowBareDomain: true })).toBeNull()
    expect(normalizeLinkUrl('not a valid url', { allowBareDomain: true })).toBeNull()
  })

  it('auto-completes bare domains with https:// and emails with mailto: when allowBareDomain is enabled', () => {
    expect(normalizeLinkUrl('github.com/user/repo', { allowBareDomain: true })).toBe(
      'https://github.com/user/repo',
    )
    expect(normalizeLinkUrl('www.example.com/demo', { allowBareDomain: true })).toBe(
      'https://www.example.com/demo',
    )
    expect(normalizeLinkUrl('lin.mu@example.com', { allowBareDomain: true })).toBe(
      'mailto:lin.mu@example.com',
    )
    expect(normalizeLinkUrl('github.com/user/repo', { allowBareDomain: false })).toBeNull()
  })

  it('strips trailing Chinese/English punctuation while preserving balanced parentheses in URLs', () => {
    expect(splitTextWithUrls('详情见 https://example.com/path，以及 https://a.com/x。')).toEqual([
      { text: '详情见 ', href: null },
      { text: 'https://example.com/path', href: 'https://example.com/path' },
      { text: '，以及 ', href: null },
      { text: 'https://a.com/x', href: 'https://a.com/x' },
      { text: '。', href: null },
    ])

    expect(
      splitTextWithUrls(
        'Wiki: https://en.wikipedia.org/wiki/React_(software), see (https://example.com/a)!',
      ),
    ).toEqual([
      { text: 'Wiki: ', href: null },
      {
        text: 'https://en.wikipedia.org/wiki/React_(software)',
        href: 'https://en.wikipedia.org/wiki/React_(software)',
      },
      { text: ', see (', href: null },
      { text: 'https://example.com/a', href: 'https://example.com/a' },
      { text: ')!', href: null },
    ])
  })
})

describe('Clipboard rich-text paste sanitization', () => {
  it('preserves mixed normal and bold text while stripping external styles and Google Docs fake bold', () => {
    const googleDocsHtml =
      '<b style="font-weight:normal;" id="docs-internal-guid">' +
      '<span style="font-size:14pt;color:red;background:yellow;font-weight:400">普通文字</span>' +
      '<span style="font-weight:700">核心指标提升 30%</span>' +
      '<span style="font-weight:normal">，完成上线</span>' +
      '</b>'

    const result = parseClipboardToInlineNodes({ html: googleDocsHtml })
    expect(richTextValueSchema.parse(result)).toEqual([
      { type: 'text', text: '普通文字' },
      { type: 'text', text: '核心指标提升 30%', bold: true },
      { type: 'text', text: '，完成上线' },
    ])
  })

  it('preserves valid links with nested bold and strips dangerous protocols and unsafe tags', () => {
    const dirtyHtml =
      '<p>开源仓库：<a href="https://github.com/user/repo"><b>GitHub</b> 主页</a>' +
      '<script>alert(1)</script><style>.x{color:red}</style>' +
      '，<a href="javascript:alert(1)">危险链接</a>' +
      '，<a href="data:text/html,evil">数据链接</a></p>'

    const result = parseClipboardToInlineNodes({ html: dirtyHtml })
    expect(richTextValueSchema.parse(result)).toEqual([
      { type: 'text', text: '开源仓库：' },
      {
        type: 'link',
        href: 'https://github.com/user/repo',
        children: [
          { type: 'text', text: 'GitHub', bold: true },
          { type: 'text', text: ' 主页' },
        ],
      },
      { type: 'text', text: '，危险链接，数据链接' },
    ])
  })

  it('preserves multiline breaks and linkifies bare URLs in both HTML and plain text', () => {
    const plain = '第一行：https://github.com/a/b。\n第二行：(https://example.com/demo)'
    expect(richTextValueSchema.parse(parseClipboardToInlineNodes({ plain }))).toEqual([
      { type: 'text', text: '第一行：' },
      {
        type: 'link',
        href: 'https://github.com/a/b',
        children: [{ type: 'text', text: 'https://github.com/a/b' }],
      },
      { type: 'text', text: '。' },
      { type: 'break' },
      { type: 'text', text: '第二行：(' },
      {
        type: 'link',
        href: 'https://example.com/demo',
        children: [{ type: 'text', text: 'https://example.com/demo' }],
      },
      { type: 'text', text: ')' },
    ])

    const html = '<p>段落一 <b>https://example.com/docs</b></p><p>段落二</p>'
    expect(richTextValueSchema.parse(parseClipboardToInlineNodes({ html }))).toEqual([
      { type: 'text', text: '段落一 ' },
      {
        type: 'link',
        href: 'https://example.com/docs',
        children: [{ type: 'text', text: 'https://example.com/docs', bold: true }],
      },
      { type: 'break' },
      { type: 'text', text: '段落二' },
    ])
  })

  it('linkifies bare URLs inside existing InlineNode arrays while preserving bold formatting', () => {
    const nodes = linkifyInlineNodes([
      { type: 'text', text: '访问 https://example.com/a_(1)，完成验证', bold: true },
    ])
    expect(nodes).toEqual([
      { type: 'text', text: '访问 ', bold: true },
      {
        type: 'link',
        href: 'https://example.com/a_(1)',
        children: [{ type: 'text', text: 'https://example.com/a_(1)', bold: true }],
      },
      { type: 'text', text: '，完成验证', bold: true },
    ])
  })
})

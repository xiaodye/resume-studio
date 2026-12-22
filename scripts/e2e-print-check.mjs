import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import http from 'node:http'
import process from 'node:process'

import { chromium } from 'playwright-core'

const PORT = 4179
const URL = `http://127.0.0.1:${PORT}/`

function resolveChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return undefined
}

function probeHttp(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    req.on('error', () => resolve(0))
    req.setTimeout(1500, () => {
      req.destroy()
      resolve(0)
    })
  })
}

async function waitForServer(url, getLogs, hasExited, timeoutMs = 20000) {
  const started = Date.now()
  let lastStatus = 0
  while (Date.now() - started < timeoutMs) {
    if (hasExited()) {
      throw new Error(`Preview server exited before becoming ready:\n${getLogs()}`)
    }
    lastStatus = await probeHttp(url)
    if (lastStatus >= 200 && lastStatus < 400) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Timed out waiting for preview server at ${url} (last status=${lastStatus})\n${getLogs()}`)
}

async function run() {
  const server = spawn(
    'pnpm',
    ['exec', 'vite', 'dev', '--host', '127.0.0.1', '--port', String(PORT), '--bypass-lock'],
    {
      stdio: 'pipe',
      detached: true,
    },
  )
  let logs = ''
  let exited = false
  server.on('exit', () => {
    exited = true
  })
  server.stdout?.on('data', (chunk) => {
    logs += chunk.toString()
  })
  server.stderr?.on('data', (chunk) => {
    logs += chunk.toString()
  })

  let browser
  try {
    await waitForServer(URL, () => logs, () => exited)

    const executablePath = resolveChromeExecutable()
    browser = await chromium.launch({
      headless: true,
      executablePath,
    })

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    await page.goto(URL, { waitUntil: 'networkidle' })
    await page.waitForSelector('#resume')

    // 1. Verify fixed section order
    const sectionOrder = await page.$$eval('#resume > section[data-section]', (nodes) =>
      nodes.map((n) => n.getAttribute('data-section')),
    )
    assert.deepEqual(sectionOrder, ['education', 'skills', 'internships', 'personal'])

    // 2. Verify long company name stays single-line BOTH with logo and without logo
    const companyNameSelector = '.internship .company-bar .company-name'
    await page.$eval(companyNameSelector, (el) => {
      el.textContent = '蒸汽记忆科技有限公司'
      el.dispatchEvent(new Event('input', { bubbles: true }))
    })

    const withLogoMetrics = await page.$eval(companyNameSelector, (el) => {
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.4
      return { height: rect.height, lineHeight }
    })
    assert.ok(
      withLogoMetrics.height <= withLogoMetrics.lineHeight * 1.5,
      `Long company name wrapped with logo: height=${withLogoMetrics.height}, lineHeight=${withLogoMetrics.lineHeight}`,
    )

    // Delete logo via sidebar button and verify long company name still stays single-line
    await page.getByRole('button', { name: '删除 Logo' }).click()
    await page.waitForSelector('.internship .company-bar.no-logo')
    const withoutLogoMetrics = await page.$eval(companyNameSelector, (el) => {
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.4
      return { height: rect.height, lineHeight }
    })
    assert.ok(
      withoutLogoMetrics.height <= withoutLogoMetrics.lineHeight * 1.5,
      `Long company name wrapped without logo: height=${withoutLogoMetrics.height}, lineHeight=${withoutLogoMetrics.lineHeight}`,
    )

    // 3. Add a hyperlink by typing bare URL and blurring, and select a bullet + show empty portrait placeholder
    const contactSelector = '.contact-line'
    await page.$eval(contactSelector, (el) => {
      el.focus()
      el.textContent = 'GitHub：https://github.com/xiaodye/resume-studio'
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.blur()
    })
    await page.waitForSelector('#resume a[href="https://github.com/xiaodye/resume-studio"]')

    await page.click('.project ul > li')
    await page.waitForSelector('.project ul > li.selected')

    // Enable portrait switch (empty photo -> placeholder visible on screen, must hide in print)
    await page.getByRole('switch', { name: '显示证件照' }).click()
    await page.waitForSelector('#resume:not(.hide-photo) .portrait-area.empty')

    // 4. Emulate @media print and assert chrome hidden, outlines hidden, transform none, hyperlink styled
    await page.emulateMedia({ media: 'print' })

    const printAudit = await page.evaluate(() => {
      const displayOf = (sel) => {
        const el = document.querySelector(sel)
        return el ? getComputedStyle(el).display : 'missing'
      }
      const paper = document.querySelector('#resume')
      const paperStyle = getComputedStyle(paper)
      const selectedLi = document.querySelector('.project ul > li.selected')
      const selectedLiStyle = selectedLi ? getComputedStyle(selectedLi) : null
      const link = document.querySelector('#resume a')
      const linkStyle = link ? getComputedStyle(link) : null

      return {
        topbarDisplay: displayOf('.workbench-topbar'),
        asideDisplay: displayOf('aside'),
        canvasToolbarDisplay: displayOf('.canvas-toolbar'),
        editHelpDisplay: displayOf('.edit-help'),
        emptyPortraitDisplay: displayOf('.portrait-area.empty'),
        paperTransform: paperStyle.transform,
        paperBoxShadow: paperStyle.boxShadow,
        selectedLiOutline: selectedLiStyle?.outlineStyle,
        linkTextDecorationLine: linkStyle?.textDecorationLine,
        linkColor: linkStyle?.color,
        pageRuleText: document.getElementById('page-rule')?.textContent ?? '',
      }
    })

    assert.equal(printAudit.topbarDisplay, 'none', 'Topbar must be hidden in print media')
    assert.equal(printAudit.asideDisplay, 'none', 'Sidebar must be hidden in print media')
    assert.equal(printAudit.canvasToolbarDisplay, 'none', 'Canvas toolbar must be hidden in print media')
    assert.equal(printAudit.editHelpDisplay, 'none', 'Edit help must be hidden in print media')
    assert.equal(printAudit.emptyPortraitDisplay, 'none', 'Empty portrait placeholder must be hidden in print media')
    assert.equal(printAudit.paperTransform, 'none', 'Paper scale transform must be cleared in print media')
    assert.equal(printAudit.paperBoxShadow, 'none', 'Paper shadow must be removed in print media')
    assert.equal(printAudit.selectedLiOutline, 'none', 'Selected bullet outline must be hidden in print media')
    assert.ok(
      printAudit.linkTextDecorationLine?.includes('underline'),
      `Hyperlink underline missing in print: ${printAudit.linkTextDecorationLine}`,
    )
    assert.equal(printAudit.linkColor, 'rgb(24, 62, 89)', 'Hyperlink must keep brand color in print media')
    assert.ok(printAudit.pageRuleText.includes('@page'), 'Dynamic @page rule must exist')

    console.log('E2E_PRINT_CHECK_PASSED', printAudit)
  } finally {
    if (browser) await browser.close()
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGTERM')
      } catch {
        server.kill('SIGTERM')
      }
    }
  }
}

run().catch((err) => {
  console.error('E2E_PRINT_CHECK_FAILED:', err)
  process.exit(1)
})

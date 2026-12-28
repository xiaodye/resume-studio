import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import process from 'node:process'

import { chromium } from 'playwright-core'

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

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close((err) => (err ? reject(err) : resolve(port)))
    })
  })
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

async function waitForServer(url, getLogs, getFailure, timeoutMs = 20000) {
  const started = Date.now()
  let lastStatus = 0
  while (Date.now() - started < timeoutMs) {
    const failure = getFailure()
    if (failure) {
      throw new Error(`Dev server failed before becoming ready (${failure}):\n${getLogs()}`)
    }
    lastStatus = await probeHttp(url)
    if (lastStatus >= 200 && lastStatus < 400) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(
    `Timed out waiting for dev server at ${url} (last status=${lastStatus})\n${getLogs()}`,
  )
}

async function measureCompanyName(page, selector) {
  return page.$eval(selector, (el) => {
    const style = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    const lineHeight =
      Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.4
    return { height: rect.height, lineHeight }
  })
}

async function run() {
  const port = await getFreePort()
  const url = `http://127.0.0.1:${port}/`

  const server = spawn(
    'pnpm',
    [
      'exec',
      'vite',
      'dev',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
      '--bypass-lock',
    ],
    {
      stdio: 'pipe',
      detached: true,
    },
  )

  let logs = ''
  let failureReason = null
  server.on('error', (err) => {
    failureReason = err.message
  })
  server.on('exit', (code, signal) => {
    failureReason = `exited with code=${code} signal=${signal}`
  })
  server.stdout?.on('data', (chunk) => {
    logs += chunk.toString()
  })
  server.stderr?.on('data', (chunk) => {
    logs += chunk.toString()
  })

  let browser
  let cleanedUp = false
  const cleanup = async () => {
    if (cleanedUp) return
    cleanedUp = true
    try {
      if (browser) await browser.close()
    } catch {
      // ignore close errors during teardown
    }
    if (server.pid) {
      try {
        process.kill(-server.pid, 'SIGTERM')
      } catch {
        try {
          server.kill('SIGTERM')
        } catch {
          // already exited
        }
      }
    }
  }

  const onSignal = async (sig) => {
    await cleanup()
    process.exit(sig === 'SIGINT' ? 130 : 143)
  }
  process.once('SIGINT', onSignal)
  process.once('SIGTERM', onSignal)

  try {
    await waitForServer(
      url,
      () => logs,
      () => failureReason,
    )

    const executablePath = resolveChromeExecutable()
    browser = await chromium.launch({
      headless: true,
      executablePath,
    })

    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    await page.goto(url, { waitUntil: 'networkidle' })
    const defaultResumeLink = page.getByRole('link', { name: /默认示例简历/ })
    await defaultResumeLink.waitFor({ state: 'visible' })

    // 0. Verify dashboard live read-only A4 thumbnail rendering, real paper scale fit, zero editability, responsive mobile fit, and @page isolation
    const auditDashboardViewport = async (label) => {
      const audit = await page.evaluate(() => {
        const thumbPaper = document.querySelector('.resume-paper.read-only')
        const thumbContainer = thumbPaper?.closest('[aria-hidden="true"]')
        const containerRect = thumbContainer?.getBoundingClientRect()
        const paperRect = thumbPaper?.getBoundingClientRect()
        return {
          hasReadOnlyPaper: Boolean(thumbPaper),
          editableCount: document.querySelectorAll('[contenteditable="true"]').length,
          nestedAnchorCount: thumbPaper ? thumbPaper.querySelectorAll('a').length : -1,
          hasPageRule: document.getElementById('page-rule') !== null,
          hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
          containerWidth: containerRect?.width ?? 0,
          containerHeight: containerRect?.height ?? 0,
          scaledPaperWidth: paperRect?.width ?? 0,
        }
      })
      assert.equal(
        audit.hasReadOnlyPaper,
        true,
        `[${label}] Dashboard must render read-only A4 paper`,
      )
      assert.equal(
        audit.editableCount,
        0,
        `[${label}] Dashboard thumbnails must not be contenteditable`,
      )
      assert.equal(
        audit.nestedAnchorCount,
        0,
        `[${label}] Dashboard thumbnails must not render nested <a>`,
      )
      assert.equal(
        audit.hasPageRule,
        false,
        `[${label}] Dashboard must not inject editor @page style`,
      )
      assert.equal(
        audit.hasHorizontalOverflow,
        false,
        `[${label}] Dashboard thumbnail grid must not cause horizontal overflow`,
      )
      const expectedA4Ratio = 210 / 297
      const actualThumbRatio = audit.containerWidth / audit.containerHeight
      assert.ok(
        Math.abs(actualThumbRatio - expectedA4Ratio) < 0.03,
        `[${label}] Thumbnail aspect ratio drift: got ${actualThumbRatio}, expected ${expectedA4Ratio}`,
      )
      assert.ok(
        Math.abs(audit.scaledPaperWidth - audit.containerWidth) <= 2,
        `[${label}] Scaled read-only paper width (${audit.scaledPaperWidth}) did not match container (${audit.containerWidth})`,
      )
    }

    await auditDashboardViewport('desktop-1440')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(100)
    await auditDashboardViewport('mobile-390')
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.waitForTimeout(100)

    await defaultResumeLink.click()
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

    const withLogoMetrics = await measureCompanyName(page, companyNameSelector)
    assert.ok(
      withLogoMetrics.height <= withLogoMetrics.lineHeight * 1.5,
      `Long company name wrapped with logo: height=${withLogoMetrics.height}, lineHeight=${withLogoMetrics.lineHeight}`,
    )

    // Delete logo via sidebar button and verify long company name still stays single-line
    await page.getByRole('button', { name: '删除 Logo' }).click()
    await page.waitForSelector('.internship .company-bar.no-logo')
    const withoutLogoMetrics = await measureCompanyName(page, companyNameSelector)
    assert.ok(
      withoutLogoMetrics.height <= withoutLogoMetrics.lineHeight * 1.5,
      `Long company name wrapped without logo: height=${withoutLogoMetrics.height}, lineHeight=${withoutLogoMetrics.lineHeight}`,
    )

    // 3. Verify real-DOM zoom wrapper height sync (100% vs 125%)
    const wrapHeightAt100 = await page.$eval(
      '#paperWrap',
      (el) => el.getBoundingClientRect().height,
    )
    await page.getByRole('button', { name: /预览缩放/ }).click()
    await page.getByRole('option', { name: '125%' }).click()
    await page.waitForFunction(
      () => document.querySelector('#resume')?.style.transform === 'scale(1.25)',
    )
    const wrapHeightAt125 = await page.$eval(
      '#paperWrap',
      (el) => el.getBoundingClientRect().height,
    )
    const zoomRatio = wrapHeightAt125 / wrapHeightAt100
    assert.ok(
      Math.abs(zoomRatio - 1.25) < 0.03,
      `#paperWrap height did not scale by 1.25x: ratio=${zoomRatio}`,
    )

    // 4. Verify real-DOM pagination overflow warning when font size & line height grow via real Slider keyboard interaction
    const fontSlider = page.getByRole('slider', { name: /正文字号/ })
    await fontSlider.focus()
    await page.keyboard.press('End')
    const lineHeightSlider = page.getByRole('slider', { name: /行距/ })
    await lineHeightSlider.focus()
    await page.keyboard.press('End')
    await page.waitForSelector('.page-status.warning', { timeout: 5000 })
    const overflowStatus = await page.textContent('.page-status')
    assert.ok(
      overflowStatus?.includes('内容超过一页'),
      `Expected overflow pagination warning, got: ${overflowStatus}`,
    )

    // 5. Add a hyperlink by typing bare URL and blurring, select a project bullet, show empty portrait placeholder, and open a HeroUI Modal
    const contactSelector = '.contact-line'
    await page.$eval(contactSelector, (el) => {
      el.focus()
      el.textContent = 'GitHub：https://github.com/xiaodye/resume-studio'
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.blur()
    })
    await page.waitForSelector('#resume a[href="https://github.com/xiaodye/resume-studio"]')

    await page.click('.project ul > li')
    await page.waitForSelector('.project.selected')
    await page.waitForSelector('.project ul > li.selected')

    // Enable portrait switch (empty photo -> placeholder visible on screen, must hide in print)
    await page.getByRole('switch', { name: '显示证件照' }).click()
    await page.waitForSelector('#resume:not(.hide-photo) .portrait-area.empty')

    // Open HeroUI LogoPickerModal and keep it open while emulating print
    await page.getByRole('button', { name: '选择 / 替换' }).click()
    await page.waitForSelector('[role="dialog"]')

    // 6. Emulate @media print and assert chrome, modal dialog + backdrop, outlines, transform, pagination rules, and hyperlink styles
    await page.emulateMedia({ media: 'print' })

    const printAudit = await page.evaluate(() => {
      const displayOf = (sel) => {
        const el = document.querySelector(sel)
        return el ? getComputedStyle(el).display : 'missing'
      }
      const paper = document.querySelector('#resume')
      const paperStyle = getComputedStyle(paper)
      const bodyStyle = getComputedStyle(document.body)
      const selectedProject = document.querySelector('.project.selected')
      const selectedLi = document.querySelector('.project ul > li.selected')
      const sectionTitle = document.querySelector('#resume .section-title')
      const link = document.querySelector('#resume a')
      const dialog = document.querySelector('[role="dialog"]')
      const modalBackdrop = document
        .querySelector('[role="dialog"]')
        ?.closest('[data-slot="wrapper"]')?.previousElementSibling

      const backBtn = document.querySelector('button[aria-label="返回管理页"]')
      const titleEditBtn = document.querySelector('button[aria-label^="编辑简历标题"]')
      const switcherBtn = document.querySelector('button[aria-label="切换简历"]')

      return {
        topbarDisplay: displayOf('.workbench-topbar'),
        backBtnWidth: backBtn ? backBtn.getBoundingClientRect().width : -1,
        titleEditBtnWidth: titleEditBtn ? titleEditBtn.getBoundingClientRect().width : -1,
        switcherBtnWidth: switcherBtn ? switcherBtn.getBoundingClientRect().width : -1,
        asideDisplay: displayOf('aside'),
        canvasToolbarDisplay: displayOf('.canvas-toolbar'),
        editHelpDisplay: displayOf('.edit-help'),
        emptyPortraitDisplay: displayOf('.portrait-area.empty'),
        modalDialogDisplay: dialog ? getComputedStyle(dialog).display : 'missing',
        modalBackdropDisplay: modalBackdrop ? getComputedStyle(modalBackdrop).display : 'missing',
        modalBackdropWidth: modalBackdrop ? modalBackdrop.getBoundingClientRect().width : -1,
        paperTransform: paperStyle.transform,
        paperBoxShadow: paperStyle.boxShadow,
        bodyPrintColorAdjust: bodyStyle.printColorAdjust || bodyStyle.webkitPrintColorAdjust,
        selectedProjectOutline: selectedProject
          ? getComputedStyle(selectedProject).outlineStyle
          : 'missing',
        selectedLiOutline: selectedLi ? getComputedStyle(selectedLi).outlineStyle : 'missing',
        sectionTitleBreakAfter: sectionTitle
          ? getComputedStyle(sectionTitle).breakAfter
          : 'missing',
        liBreakInside: selectedLi ? getComputedStyle(selectedLi).breakInside : 'missing',
        linkTextDecorationLine: link ? getComputedStyle(link).textDecorationLine : 'missing',
        linkColor: link ? getComputedStyle(link).color : 'missing',
        pageRuleText: document.getElementById('page-rule')?.textContent ?? '',
      }
    })

    assert.equal(printAudit.topbarDisplay, 'none', 'Topbar must be hidden in print media')
    assert.equal(printAudit.backBtnWidth, 0, 'Back button must be hidden in print media')
    assert.equal(
      printAudit.titleEditBtnWidth,
      0,
      'Inline title button must be hidden in print media',
    )
    assert.equal(
      printAudit.switcherBtnWidth,
      0,
      'Resume switcher button must be hidden in print media',
    )
    assert.equal(printAudit.asideDisplay, 'none', 'Sidebar must be hidden in print media')
    assert.equal(
      printAudit.canvasToolbarDisplay,
      'none',
      'Canvas toolbar must be hidden in print media',
    )
    assert.equal(printAudit.editHelpDisplay, 'none', 'Edit help must be hidden in print media')
    assert.equal(
      printAudit.emptyPortraitDisplay,
      'none',
      'Empty portrait placeholder must be hidden in print media',
    )
    assert.equal(
      printAudit.modalDialogDisplay,
      'none',
      'Open HeroUI modal dialog must be hidden in print media',
    )
    assert.ok(
      printAudit.modalBackdropDisplay === 'none' || printAudit.modalBackdropWidth === 0,
      `Open HeroUI modal backdrop must be hidden in print media: display=${printAudit.modalBackdropDisplay}, width=${printAudit.modalBackdropWidth}`,
    )
    assert.equal(
      printAudit.paperTransform,
      'none',
      'Paper scale transform must be cleared in print media',
    )
    assert.equal(printAudit.paperBoxShadow, 'none', 'Paper shadow must be removed in print media')
    assert.equal(
      printAudit.bodyPrintColorAdjust,
      'exact',
      'print-color-adjust: exact must be active',
    )
    assert.equal(
      printAudit.selectedProjectOutline,
      'none',
      'Selected project outline must be hidden in print media',
    )
    assert.equal(
      printAudit.selectedLiOutline,
      'none',
      'Selected bullet outline must be hidden in print media',
    )
    assert.equal(
      printAudit.sectionTitleBreakAfter,
      'avoid',
      'Section title must set break-after: avoid',
    )
    assert.equal(printAudit.liBreakInside, 'avoid', 'Bullet item must set break-inside: avoid')
    assert.ok(
      printAudit.linkTextDecorationLine?.includes('underline'),
      `Hyperlink underline missing in print: ${printAudit.linkTextDecorationLine}`,
    )
    assert.equal(
      printAudit.linkColor,
      'rgb(24, 62, 89)',
      'Hyperlink must keep brand color in print media',
    )
    assert.ok(printAudit.pageRuleText.includes('@page'), 'Dynamic @page rule must exist')

    console.log('E2E_PRINT_CHECK_PASSED', {
      zoomRatio: Number(zoomRatio.toFixed(3)),
      overflowStatus,
      ...printAudit,
    })
  } finally {
    process.removeListener('SIGINT', onSignal)
    process.removeListener('SIGTERM', onSignal)
    await cleanup()
  }
}

run().catch((err) => {
  console.error('E2E_PRINT_CHECK_FAILED:', err)
  process.exit(1)
})

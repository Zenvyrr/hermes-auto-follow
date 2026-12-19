/**
 * auto-follow — works around Hermes Desktop issue #170752: the chat stops
 * following new output and shows "Scroll to bottom" even though you were at
 * the bottom. When that pill appears and YOU didn't scroll up, this clicks it.
 *
 * You're treated as "reading up" (no auto-click) after you:
 *   - scroll up with the mouse/trackpad inside the chat,
 *   - press PageUp / Home (or ArrowUp outside a text field),
 *   - drag the chat's scrollbar,
 *   - click inside the chat right before the pill appears (e.g. timeline jump).
 * That resets as soon as you're back at the bottom (the pill disappears).
 * Turn it off any time in Settings → Plugins.
 */

const ID = 'auto-follow'
const PILL = '.thread-jump-button'

function install() {
  let detached = false
  let lastClick = 0
  let lastAuto = 0
  let raf = 0

  const visiblePill = () => {
    for (const el of document.querySelectorAll(PILL)) {
      if (el.getAttribute('aria-hidden') === 'false') return el
    }
    return null
  }

  // Is this node inside the chat thread (an ancestor that also holds the pill)?
  const inThread = node => {
    for (let el = node; el && el !== document.body; el = el.parentElement) {
      if (el.querySelector && el.querySelector(PILL)) return true
    }
    return false
  }

  const check = () => {
    raf = 0
    const pill = visiblePill()
    if (!pill) { detached = false; return }          // at bottom again → re-arm
    if (detached) return                             // user is reading up
    const now = Date.now()
    if (now - lastClick < 1500) { detached = true; return } // pill came from a user click
    if (now - lastAuto < 250) return                 // don't hammer
    lastAuto = now
    pill.click()
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(check) }

  const onWheel = e => { if (e.deltaY < 0 && inThread(e.target)) detached = true }
  const onKey = e => {
    const typing = e.target && (e.target.closest?.('textarea, input, [contenteditable="true"]'))
    if (e.key === 'PageUp' || e.key === 'Home' || (e.key === 'ArrowUp' && !typing)) {
      if (inThread(document.activeElement || e.target) || !typing) detached = true
    }
  }
  const onDown = e => {
    const t = e.target
    if (t && t.closest && t.closest(PILL)) { detached = false; return }  // user clicked the pill
    // click on a scrollbar (pointer beyond the element's client width)
    if (t instanceof Element && t.scrollHeight > t.clientHeight && e.offsetX > t.clientWidth && inThread(t)) {
      detached = true
      return
    }
    if (inThread(t)) lastClick = Date.now()
  }

  const mo = new MutationObserver(schedule)
  mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-hidden'] })
  const timer = setInterval(schedule, 1000)
  window.addEventListener('wheel', onWheel, { passive: true, capture: true })
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('pointerdown', onDown, true)

  return () => {
    mo.disconnect(); clearInterval(timer); if (raf) cancelAnimationFrame(raf)
    window.removeEventListener('wheel', onWheel, { capture: true })
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('pointerdown', onDown, true)
  }
}

export default {
  id: ID,
  name: 'Auto-follow chat',
  register(ctx) {
    // Hot reload / re-enable: tear down any previous instance first.
    try { window.__hermesAutoFollowDispose?.() } catch {}
    const dispose = install()
    window.__hermesAutoFollowDispose = dispose
    // Disabling in Settings → Plugins (or a reload) removes every listener.
    ctx.onDispose?.(() => {
      dispose()
      if (window.__hermesAutoFollowDispose === dispose) delete window.__hermesAutoFollowDispose
    })
  }
}

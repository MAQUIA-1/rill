import { useEffect, useState } from 'react'
import { text } from '../i18n'
import { ConfirmActions } from '../ui/components/ConfirmActions'
import { Sheet } from '../ui/components/Sheet'

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>
}

const dismissalKey = 'rill.installPromptDismissed'

function dismissedThisSession() {
  try { return sessionStorage.getItem(dismissalKey) === '1' } catch { return false }
}

export function InstallPrompt({ eligible }: { eligible: boolean }) {
  const [offer, setOffer] = useState<InstallPromptEvent>()
  const [dismissed, setDismissed] = useState(dismissedThisSession)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const agent = navigator.userAgent
    if (!/Android\b/.test(agent) || !/\bChrome\//.test(agent) || /\b(?:EdgA|OPR|SamsungBrowser)\//.test(agent)) return
    const standalone = matchMedia('(display-mode: standalone)')
    if (standalone.matches) return

    function receive(event: Event) {
      const prompt = event as InstallPromptEvent
      if (typeof prompt.prompt !== 'function') return
      event.preventDefault()
      if (!dismissed) setOffer(prompt)
    }
    function installed() { setDismissed(true); setOffer(undefined) }
    window.addEventListener('beforeinstallprompt', receive)
    window.addEventListener('appinstalled', installed)
    return () => {
      window.removeEventListener('beforeinstallprompt', receive)
      window.removeEventListener('appinstalled', installed)
    }
  }, [dismissed])

  function dismiss() {
    setDismissed(true)
    setOffer(undefined)
    try { sessionStorage.setItem(dismissalKey, '1') } catch { /* The current page still remembers dismissal. */ }
  }

  async function install() {
    if (!offer || pending) return
    setPending(true)
    try {
      await offer.prompt()
      dismiss()
    } catch {
      setOffer(undefined)
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  if (!eligible || dismissed || (!offer && !failed)) return null
  return <Sheet title={text.installApp} description={failed ? text.installFromMenu : text.installDescription}
    close={dismiss} dismissDisabled={pending} footer={!failed && <ConfirmActions label={text.install}
      cancelLabel={text.later} pending={pending} cancel={dismiss} confirm={() => void install()} />} />
}

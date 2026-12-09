'use client'

import { useEffect, useRef } from 'react'

const FORM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * Embeds a FAPI order form. FAPI's loader renders the form next to its own <script> tag
 * (document.currentScript), so the script element is created inside the container.
 */
export function FapiForm({ formId }: { formId: string }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = ref.current
    // Load once per container: re-running would render a second form and count a second visit in FAPI.
    if (!container || !FORM_ID.test(formId) || container.dataset.loaded === formId) return
    container.dataset.loaded = formId
    container.replaceChildren()
    const script = document.createElement('script')
    script.src = `https://form.fapi.cz/script.php?id=${formId}`
    script.async = false
    container.appendChild(script)
  }, [formId])

  if (!FORM_ID.test(formId)) return <p className="form-placeholder">Objednávkový formulář zatím není nastavený.</p>
  return (
    <div className="fapi-form" data-fapi-form={formId} ref={ref}>
      <noscript>Pro objednávku je potřeba povolit JavaScript.</noscript>
    </div>
  )
}

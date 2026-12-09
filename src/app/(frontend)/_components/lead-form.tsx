'use client'

import { useState } from 'react'

/**
 * Placeholder for the former Elementor sign-up forms. The e-mailing integration
 * (Ecomail) is a separate launch task, so this form intentionally sends nothing.
 */
export function LeadForm({ askName, buttonLabel, withMessage }: { askName: boolean; buttonLabel: string; withMessage: boolean }) {
  const [sent, setSent] = useState(false)
  if (sent) return <p className="form-placeholder" role="status">Přihlášení zatím není napojené. Formulář nic neodeslal.</p>
  return (
    <form className="lead-form" onSubmit={(event) => { event.preventDefault(); setSent(true) }}>
      {askName && <label>Jméno<input autoComplete="given-name" name="name" type="text" /></label>}
      <label>E-mail<input autoComplete="email" name="email" required type="email" /></label>
      {withMessage && <label>Zpráva<textarea name="message" rows={5} /></label>}
      <button className="button button--primary" type="submit">{buttonLabel}</button>
    </form>
  )
}

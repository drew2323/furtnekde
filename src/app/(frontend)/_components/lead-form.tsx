'use client'

import { useState } from 'react'

type State = { kind: 'idle' | 'sending' } | { kind: 'done' | 'error'; message: string }

/**
 * Sign-up form: with a campaign it adds the contact to the campaign's Ecomail list via
 * /api/subscribe. With a message field it is the contact form and e-mails the team via /api/contact.
 */
export function LeadForm({
  askName, buttonLabel, withMessage, campaign, thankYouHref,
}: { askName: boolean; buttonLabel: string; withMessage: boolean; campaign?: number; thankYouHref?: string }) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const live = withMessage || campaign !== undefined

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!live) {
      setState({ kind: 'done', message: 'Přihlášení zatím není napojené. Formulář nic neodeslal.' })
      return
    }
    const form = new FormData(event.currentTarget)
    setState({ kind: 'sending' })
    try {
      // The contact form (with a message) e-mails the team; sign-up forms go to Ecomail.
      const res = await fetch(withMessage ? '/api/contact' : '/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campaign, email: form.get('email'), name: form.get('name'), message: form.get('message'),
          website: form.get('website'), page: window.location.pathname,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || !body.ok) {
        setState({ kind: 'error', message: body.message || 'Odeslání se nepodařilo, zkuste to prosím znovu.' })
        return
      }
      const target = thankYouHref || body.redirect
      if (target) {
        window.location.assign(target)
        return
      }
      setState({ kind: 'done', message: body.message || 'Díky! Mrkněte do e-mailu.' })
    } catch {
      setState({ kind: 'error', message: 'Odeslání se nepodařilo, zkuste to prosím znovu.' })
    }
  }

  if (state.kind === 'done') return <p className="form-placeholder" role="status">{state.message}</p>
  return (
    <form className="lead-form" onSubmit={onSubmit}>
      {askName && <label>Jméno<input autoComplete="given-name" maxLength={100} name="name" type="text" /></label>}
      <label>E-mail<input autoComplete="email" name="email" required type="email" /></label>
      {withMessage && <label>Zpráva<textarea maxLength={5000} name="message" required rows={5} /></label>}
      <label aria-hidden="true" className="hp">Web<input autoComplete="off" name="website" tabIndex={-1} type="text" /></label>
      {state.kind === 'error' && <p className="form-error" role="alert">{state.message}</p>}
      <button className="button button--primary" disabled={state.kind === 'sending'} type="submit">
        {state.kind === 'sending' ? 'Odesílám…' : buttonLabel}
      </button>
    </form>
  )
}

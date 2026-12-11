import type { ReactNode } from 'react'

import { getSiteGlobals } from '../page-data'
import { LetovaShell } from './letova-shell'

/** Every subpage uses the shared design "F · Letová" frame (issue #23). */
export async function PageShell({ children }: { children: ReactNode }) {
  const { footer, navigation } = await getSiteGlobals()
  return <LetovaShell globals={{ footer, navigation }} variant="page">{children}</LetovaShell>
}

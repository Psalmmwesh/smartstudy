import type { ReactNode } from 'react'
import { ModuleProvider } from '../../context/ModuleContext'

export default function ModuleProviderMount({ children }: { children: ReactNode }) {
  return <ModuleProvider>{children}</ModuleProvider>
}

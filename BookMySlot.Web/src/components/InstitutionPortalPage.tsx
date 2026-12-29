import type { AuthResponse } from '../types/api'
import { BranchDeskPage } from './BranchDeskPage'
import { ForcePasswordChangePage } from './ForcePasswordChangePage'
import { StaffLoginPage } from './StaffLoginPage'

interface InstitutionPortalPageProps {
  auth: AuthResponse | null
  onAuthChange: (auth: AuthResponse | null) => void
  onBackToPublic: () => void
}

export function InstitutionPortalPage({
  auth,
  onAuthChange,
  onBackToPublic,
}: InstitutionPortalPageProps) {
  if (!auth) {
    return (
      <StaffLoginPage
        onLoginSuccess={onAuthChange}
        onBackToPublic={onBackToPublic}
      />
    )
  }

  if (auth.mustChangePassword) {
    return (
      <ForcePasswordChangePage
        auth={auth}
        onPasswordChanged={onAuthChange}
        onSignOut={() => onAuthChange(null)}
      />
    )
  }

  return (
    <BranchDeskPage
      auth={auth}
      onSignOut={() => onAuthChange(null)}
      onBackToPublic={onBackToPublic}
    />
  )
}
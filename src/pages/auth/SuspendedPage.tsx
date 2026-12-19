import { Navigate } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { FullScreenLoader, FullScreenMessage } from '../../components/FullScreenMessage'
import { Button } from '../../components/ui'

export default function SuspendedPage() {
  const { session, loading, isSuspended, signOut } = useAuth()

  if (loading) return <FullScreenLoader />
  if (!session) return <Navigate to="/login" replace />
  if (!isSuspended) return <Navigate to="/app" replace />

  return (
    <FullScreenMessage
      title="Your account is suspended"
      actions={<Button onClick={() => void signOut()}>Log out</Button>}
    >
      <p>You cannot use SmartStudy while your account is suspended.</p>
      <p>If you think this is a mistake, contact your university administrator and mention your username.</p>
    </FullScreenMessage>
  )
}

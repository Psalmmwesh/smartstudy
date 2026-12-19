import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../../context/AuthContext'
import { FullScreenLoader, FullScreenMessage } from '../FullScreenMessage'
import { Button } from '../ui'

/** Layout route: signed-in, non-suspended ADMIN users only. */
export default function AdminRoute() {
  const { session, profile, loading, isAdmin, isSuspended, signOut, refreshProfile } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenLoader />

  if (!session) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  if (!profile) {
    return (
      <FullScreenMessage
        title="We could not load your profile"
        actions={
          <>
            <Button onClick={() => void refreshProfile()}>Try again</Button>
            <Button variant="secondary" onClick={() => void signOut()}>
              Log out
            </Button>
          </>
        }
      >
        <p>Your account exists, but its profile could not be read. Check your connection and try again.</p>
      </FullScreenMessage>
    )
  }

  if (isSuspended) return <Navigate to="/suspended" replace />
  if (!isAdmin) return <Navigate to="/app" replace />

  return <Outlet />
}

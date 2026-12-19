import { Navigate, Outlet, useLocation } from 'react-router'
import { homePathFor, useAuth } from '../../context/AuthContext'
import { FullScreenLoader } from '../FullScreenMessage'

type LocationState = { from?: string } | null

/** Layout route for login, register and forgot-password: signed-in users are sent to their home. */
export default function GuestRoute() {
  const { session, profile, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullScreenLoader />

  if (session && profile) {
    const from = (location.state as LocationState)?.from
    const safeFrom = from && from.startsWith('/') && !from.startsWith('//') ? from : null
    const home = homePathFor(profile)
    return <Navigate to={home === '/suspended' ? home : (safeFrom ?? home)} replace />
  }

  return <Outlet />
}

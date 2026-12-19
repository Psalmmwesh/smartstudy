import { Route, Routes } from 'react-router'
import StudentRoute from './components/routes/StudentRoute'
import AdminRoute from './components/routes/AdminRoute'
import GuestRoute from './components/routes/GuestRoute'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifiedPage from './pages/auth/VerifiedPage'
import SuspendedPage from './pages/auth/SuspendedPage'
import StudentHomePage from './pages/app/StudentHomePage'
import AdminHomePage from './pages/app/AdminHomePage'
import NotFoundPage from './pages/NotFoundPage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />

      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verified" element={<VerifiedPage />} />
      <Route path="/suspended" element={<SuspendedPage />} />

      <Route element={<StudentRoute />}>
        <Route path="/app" element={<StudentHomePage />} />
      </Route>

      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminHomePage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

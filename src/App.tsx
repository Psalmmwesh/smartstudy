import { Route, Routes } from 'react-router'
import StudentRoute from './components/routes/StudentRoute'
import AdminRoute from './components/routes/AdminRoute'
import GuestRoute from './components/routes/GuestRoute'
import StudentLayout from './components/student/StudentLayout'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import VerifiedPage from './pages/auth/VerifiedPage'
import SuspendedPage from './pages/auth/SuspendedPage'
import StudentHomePage from './pages/app/StudentHomePage'
import BrowseUnitsPage from './pages/app/BrowseUnitsPage'
import UnitDetailPage from './pages/app/UnitDetailPage'
import UnitLearningPage from './pages/app/UnitLearningPage'
import MyUnitsPage from './pages/app/MyUnitsPage'
import AiExaminerHubPage from './pages/app/AiExaminerHubPage'
import AiExamPlayerPage from './pages/app/AiExamPlayerPage'
import AiExamResultsPage from './pages/app/AiExamResultsPage'
import AllEpisodesPage from './pages/app/AllEpisodesPage'
import {
  BookmarksPage,
  NotesPage,
  PastPapersPage,
  ProfilePage,
  RevisionMaterialsPage,
  SettingsPage,
  StudyProgressPage,
} from './pages/app/Phase4Pages'
import AdminLayout from './components/admin/AdminLayout'
import AdminHomePage from './pages/app/AdminHomePage'
import AdminCatalogPage from './pages/admin/AdminCatalogPage'
import AdminUnitsPage from './pages/admin/AdminUnitsPage'
import AdminUnitPage from './pages/admin/AdminUnitPage'
import AdminDocumentsPage from './pages/admin/AdminDocumentsPage'
import AdminStudentsPage from './pages/admin/AdminStudentsPage'
import AdminAiExaminerPage from './pages/admin/AdminAiExaminerPage'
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
        <Route path="/app" element={<StudentLayout />}>
          <Route index element={<StudentHomePage />} />
          <Route path="units" element={<BrowseUnitsPage />} />
          <Route path="units/:unitId" element={<UnitDetailPage />} />
          <Route path="units/:unitId/learn" element={<UnitLearningPage />} />
          <Route path="units/:unitId/learn/:episodeId" element={<UnitLearningPage />} />
          <Route path="my-units" element={<MyUnitsPage />} />
          <Route path="episodes" element={<AllEpisodesPage />} />

          {/* Documents and personal study tools */}
          <Route path="past-papers" element={<PastPapersPage />} />
          <Route path="revision" element={<RevisionMaterialsPage />} />
          <Route path="ai-examiner" element={<AiExaminerHubPage />} />
          <Route path="ai-examiner/attempt/:attemptId" element={<AiExamPlayerPage />} />
          <Route path="ai-examiner/results/:attemptId" element={<AiExamResultsPage />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="notes" element={<NotesPage />} />
          <Route path="progress" element={<StudyProgressPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>

      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminHomePage />} />
          <Route path="catalog" element={<AdminCatalogPage />} />
          <Route path="units" element={<AdminUnitsPage />} />
          <Route path="units/:unitId" element={<AdminUnitPage />} />
          <Route path="documents" element={<AdminDocumentsPage />} />
          <Route path="ai-examiner" element={<AdminAiExaminerPage />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

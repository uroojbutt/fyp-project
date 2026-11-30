import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/login/Login'
import Register from './pages/sign-up/Signup'
import ForgotPassword from './pages/forgot-password/ForgotPassword'
import AdminRoute from './components/admin-route/AdminRoute'
import DashboardLayout from './components/layout/DashboardLayout'
import Sidebar from './components/side-bar/SideBar'
import { adminLinks, studentLinks, teacherLinks } from './components/side-bar-links/SideBarLinks'

import AdminDashboard from './pages/admin/AdminDashboard'
import AdminStudents from './pages/admin/AdminStudents'
import AdminTeachers from './pages/admin/AdminTeachers'
import AdminAssignments from './pages/admin/AdminAssignments'
import AdminDeadlines from './pages/admin/AdminDeadlines'
import AdminFiles from './pages/admin/AdminFiles'
import AdminProjects from './pages/admin/AdminProjects'

import StudentDashboard from './pages/student/StudentDashboard'
import SubmitProposal from './pages/student/SubmitProposal'
import UploadFiles from './pages/student/UploadFiles'
import StudentSupervisor from './pages/student/StudentSupervisor'
import Feedback from './pages/student/Feedback'
import Notifications from './pages/student/Notifications'

import TeacherDashboard from './pages/teacher/TeacherDashboard'
import PendingRequests from './pages/teacher/PendingRequest'
import AssignedStudents from './pages/teacher/AssignedStudents'
import TeacherFiles from './pages/teacher/TeacherFiles'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      {/* Admin area */}
      <Route
        path="/admin"
        element={
          <AdminRoute>
            <DashboardLayout sidebar={<Sidebar links={adminLinks} />} />
          </AdminRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="students" element={<AdminStudents />} />
        <Route path="teachers" element={<AdminTeachers />} />
        <Route path="assignments" element={<AdminAssignments />} />
        <Route path="deadlines" element={<AdminDeadlines />} />
        <Route path="files" element={<AdminFiles />} />
        <Route path="projects" element={<AdminProjects />} />
      </Route>

      {/* Student area */}
      <Route
        path="/student"
        element={<DashboardLayout sidebar={<Sidebar links={studentLinks} />} />}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<StudentDashboard />} />
        <Route path="submit-proposal" element={<SubmitProposal />} />
        <Route path="upload-files" element={<UploadFiles />} />
        <Route path="supervisor" element={<StudentSupervisor />} />
        <Route path="feedback" element={<Feedback />} />
        <Route path="notifications" element={<Notifications />} />
      </Route>

      {/* Teacher / Instructor area */}
      <Route
        path="/instructor"
        element={<DashboardLayout sidebar={<Sidebar links={teacherLinks} />} />}
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<TeacherDashboard />} />
        <Route path="pending-request" element={<PendingRequests />} />
        <Route path="assigned-students" element={<AssignedStudents />} />
        <Route path="files" element={<TeacherFiles />} />
      </Route>
    </Routes>
  )
}
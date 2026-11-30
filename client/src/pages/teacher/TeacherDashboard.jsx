import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FaUserGraduate, FaClock, FaCheckCircle, FaExpandAlt } from 'react-icons/fa'
import api from '../../api/axios'
import StatCard from '../../components/stat-card/StatCard'

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

const isWithin7Days = (iso) => {
  if (!iso) return true
  const ts = new Date(iso).getTime()
  if (Number.isNaN(ts)) return true
  return Date.now() - ts <= SEVEN_DAYS_MS
}

const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
    : ''

const formatDueDate = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : ''

export default function TeacherDashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState({
    assignedStudents: 0,
    pendingRequests: 0,
    completedProjects: 0,
    activity: [],
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let ignore = false

    const loadStats = async () => {
      try {
        const storedUser = JSON.parse(localStorage.getItem('user') || '{}')
        const teacherId = String(storedUser._id || storedUser.id || '')

        const [statsRes, projRes, reqRes, deadlineRes] = await Promise.allSettled([
          api.get('/requests/teacher-stats'),
          api.get('/projects'),
          api.get('/requests/teacher'),
          api.get('/admin/deadlines'),
        ])

        const baseStats =
          statsRes.status === 'fulfilled' && statsRes.value.data
            ? statsRes.value.data
            : {}

        const allProjects =
          projRes.status === 'fulfilled'
            ? Array.isArray(projRes.value.data)
              ? projRes.value.data
              : projRes.value.data?.projects || []
            : []

        const myRequests =
          reqRes.status === 'fulfilled'
            ? Array.isArray(reqRes.value.data)
              ? reqRes.value.data
              : reqRes.value.data?.requests || []
            : []

        const allDeadlines =
          deadlineRes.status === 'fulfilled'
            ? Array.isArray(deadlineRes.value.data)
              ? deadlineRes.value.data
              : deadlineRes.value.data?.deadlines || []
            : []

        // Filter projects assigned to this supervisor
        const myProjects = allProjects.filter((p) => {
          const supId = typeof p.supervisorId === 'object' ? p.supervisorId?._id : p.supervisorId
          return String(supId) === teacherId
        })

        const combinedActivity = []

        // Existing activity items from /requests/teacher-stats
        if (Array.isArray(baseStats.activity)) {
          baseStats.activity.forEach((item, idx) => {
            if (isWithin7Days(item.createdAt)) {
              combinedActivity.push({
                _id: item._id || `base-act-${idx}`,
                message: item.message,
                description: item.description || '',
                createdAt: item.createdAt,
                link: '/instructor/requests',
              })
            }
          })
        }

        // 1 & 2. Student supervision requests (incoming pending, accepted, or rejected)
        myRequests.forEach((r) => {
          const studentName = r.studentId?.name || 'A student'
          const status = (r.status || '').toLowerCase()
          const createdAt = r.updatedAt || r.createdAt
          if (!isWithin7Days(createdAt)) return

          let message = ''
          if (status === 'pending') {
            message = `${studentName} sent you a supervision request.`
          } else if (status === 'accepted') {
            message = `You accepted ${studentName}'s supervision request.`
          } else if (status === 'rejected') {
            message = `You rejected ${studentName}'s supervision request.`
          }

          if (message) {
            const alreadyExists = combinedActivity.some(
              (a) => a._id === r._id || a.message === message
            )
            if (!alreadyExists) {
              combinedActivity.push({
                _id: `req-${r._id}`,
                message,
                description: '',
                createdAt,
                link: '/instructor/requests',
              })
            }
          }
        })

        // 3. Admin assigned a student to this supervisor (ONLY if NOT accepted via request)
        myProjects
          .filter((p) =>
            ['assigned', 'approved', 'in_progress', 'completed'].includes(
              (p.status || '').toLowerCase()
            )
          )
          .forEach((p) => {
            const studentName = p.studentId?.name || 'a student'
            const projectName = p.title || 'Untitled Project'
            const createdAt = p.updatedAt || p.createdAt

            const pStudentId =
              typeof p.studentId === 'object' ? p.studentId?._id : p.studentId

            const acceptedViaRequest =
              myRequests.some((r) => {
                const rStudentId =
                  typeof r.studentId === 'object' ? r.studentId?._id : r.studentId
                return (
                  String(rStudentId) === String(pStudentId) &&
                  (r.status || '').toLowerCase() === 'accepted'
                )
              }) ||
              combinedActivity.some(
                (a) =>
                  a.message.toLowerCase().includes('accepted') &&
                  a.message.toLowerCase().includes(studentName.toLowerCase())
              )

            const alreadyExists = combinedActivity.some(
              (a) => a.message.includes(studentName) && a.message.includes(projectName)
            )

            if (!acceptedViaRequest && !alreadyExists && isWithin7Days(createdAt)) {
              combinedActivity.push({
                _id: `admin-assign-${p._id}`,
                message: `Admin assigned student ${studentName} to you for project "${projectName}".`,
                description: '',
                createdAt,
                link: '/instructor/students',
              })
            }
          })

        // 4. Active Deadlines created by Admin (with description & due date)
        allDeadlines
          .filter((d) => d.status !== 'completed')
          .forEach((d) => {
            const createdAt = d.createdAt || d.updatedAt
            if (!isWithin7Days(createdAt)) return

            const rawDue = d.dueDate || d.deadline || d.date
            const dueText = rawDue
              ? d.status === 'overdue'
                ? `Was due on ${formatDueDate(rawDue)}`
                : `Due on ${formatDueDate(rawDue)}`
              : ''
            const descText = [d.description, dueText].filter(Boolean).join(' · ')
            const prefix = d.status === 'overdue' ? 'Overdue deadline' : 'Upcoming deadline'

            combinedActivity.push({
              _id: `deadline-${d._id || d.id}`,
              message: `${prefix}: ${d.title || d.name}`,
              description: descText,
              createdAt,
              link: '/instructor/students',
            })
          })

        // 5. Feedback sent by this teacher to assigned students
        const feedbackResults = await Promise.allSettled(
          myProjects.map((p) => api.get(`/files/feedback/${p._id}`))
        )

        feedbackResults.forEach((res, idx) => {
          if (res.status !== 'fulfilled') return
          const proj = myProjects[idx]
          const studentName = proj.studentId?.name || 'student'
          const rawFb = res.value.data?.feedbacks || res.value.data?.feedback || []

          rawFb.forEach((fb) => {
            const fbTeacherId =
              typeof fb.teacherId === 'object' ? fb.teacherId?._id : fb.teacherId
            const createdAt = fb.createdAt || fb.updatedAt

            if (
              (!fbTeacherId || String(fbTeacherId) === teacherId) &&
              isWithin7Days(createdAt)
            ) {
              const message = `You sent feedback "${fb.title || 'Review'}" to ${studentName} for "${proj.title}".`
              const alreadyExists = combinedActivity.some((a) => a.message === message)
              if (!alreadyExists) {
                combinedActivity.push({
                  _id: `fb-${fb._id}`,
                  message,
                  description: '',
                  createdAt,
                  link: '/instructor/feedback',
                })
              }
            }
          })
        })

        // Sort newest notifications first
        combinedActivity.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        )

        const assignedCount =
          baseStats.assignedStudents ??
          myProjects.filter((p) =>
            ['assigned', 'approved', 'in_progress', 'completed'].includes(
              (p.status || '').toLowerCase()
            )
          ).length

        const pendingCount =
          baseStats.pendingRequests ??
          myRequests.filter((r) => (r.status || '').toLowerCase() === 'pending').length

        const completedCount =
          baseStats.completedProjects ??
          myProjects.filter((p) => (p.status || '').toLowerCase() === 'completed').length

        if (!ignore) {
          setStats({
            assignedStudents: assignedCount,
            pendingRequests: pendingCount,
            completedProjects: completedCount,
            activity: combinedActivity,
          })
        }
      } catch {
        // Keep zero fallback on transient error
      } finally {
        if (!ignore) setLoading(false)
      }
    }

    loadStats()
    return () => {
      ignore = true
    }
  }, [])

  return (
    <div className="flex flex-col gap-5">
      {/* Banner */}
      <div className="bg-gradient-to-r from-emerald-500 to-green-500 rounded-xl p-5 text-white">
        <h1 className="text-lg font-semibold">Teacher Dashboard</h1>
        <p className="text-sm text-white/90">Manage your students and provide guidance on their projects.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard
          icon={<FaUserGraduate />}
          label="Assigned Students"
          value={loading ? '...' : stats.assignedStudents}
          iconColor="text-blue-500"
          bg="#e0f2fe"
        />
        <StatCard
          icon={<FaClock />}
          label="Pending Requests"
          value={loading ? '...' : stats.pendingRequests}
          iconColor="text-amber-500"
          bg="#fef3c7"
        />
        <StatCard
          icon={<FaCheckCircle />}
          label="Completed Projects"
          value={loading ? '...' : stats.completedProjects}
          iconColor="text-emerald-500"
          bg="#dcfce7"
        />
      </div>

      {/* Recent activity */}
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h2 className="text-base font-semibold text-gray-800">Recent Activity</h2>
        <p className="text-sm text-gray-500 mb-4">Latest notifications and updates</p>

        {loading ? (
          <p className="text-sm text-gray-400 border-t border-gray-100 pt-4">Loading activity...</p>
        ) : stats.activity.length === 0 ? (
          <p className="text-sm text-gray-500 border-t border-gray-100 pt-4">No recent activity yet.</p>
        ) : (
          <div className="border-t border-gray-100 pt-4 flex flex-col gap-3">
            {stats.activity.map((a) => (
              <div
                key={a._id}
                className="flex items-center gap-3 bg-gray-50 rounded-lg px-4 py-3"
              >
                <button
                  onClick={() => navigate(a.link || '/instructor/requests')}
                  title="View details"
                  className="text-gray-500 hover:text-indigo-600 transition cursor-pointer"
                >
                  <FaExpandAlt size={13} />
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800">{a.message}</p>
                  {a.description && (
                    <p className="text-xs text-gray-600 mt-0.5">{a.description}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(a.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
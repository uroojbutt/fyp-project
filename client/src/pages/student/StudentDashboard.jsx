import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { FaProjectDiagram, FaUserTie, FaComments, FaBell } from 'react-icons/fa'
import { MdFeedback } from 'react-icons/md'
import { BsCalendarX, BsClock } from 'react-icons/bs'

import api from '../../api/axios'
import StatCard from '../../components/stat-card/StatCard'
import BaseCard from '../../components/base-card/BaseCard'
import EmptyState from '../../components/empty-state/EmptyState'
import ChatWidget from '../../components/chat-widget/ChatWidget'
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

const formatStatusLabel = (status) => {
  if (!status) return 'Pending'
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()
}

const isProjectSubmissionDeadline = (title = '') =>
  title.trim().toLowerCase() === 'project submission deadline'

export const StudentDashboard = () => {
  const context = useOutletContext()
  const storedUser = JSON.parse(localStorage.getItem('user') || 'null')
  const currentUser = context?.currentUser || storedUser

  const [project, setProject] = useState(null)
  const [feedback, setFeedback] = useState([])
  const [deadlines, setDeadlines] = useState([])
  const [notifications, setNotifications] = useState([])

  useEffect(() => {
    let ignore = false

    const loadDashboardData = async () => {
      const [projectRes, deadlinesRes, filesRes, requestsRes] = await Promise.allSettled([
        api.get('/projects/my'),
        api.get('/admin/deadlines'),
        api.get('/files'),
        api.get('/requests/my'),
      ])

      let projData = null
      let formattedFeedback = []
      let formattedDeadlines = []

      // 1. Fetch Student's Latest Project & Populated Supervisor (/api/projects/my)
      if (projectRes.status === 'fulfilled') {
        const raw = projectRes.value.data?.project || projectRes.value.data
        projData = Array.isArray(raw) ? raw[0] : raw
        if (!ignore) setProject(projData || null)
      }

      // 2. Fetch Teacher Feedback (/api/files/feedback/:projectId) + Admin Rejection Remarks
      if (projData?._id) {
        try {
          const fbRes = await api.get(`/files/feedback/${projData._id}`)
          const rawFb = fbRes.data?.feedbacks || fbRes.data?.feedback || []
          if (Array.isArray(rawFb)) {
            formattedFeedback = rawFb
              .slice()
              .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
              .map((f) => ({
                _id: f._id,
                message: f.title ? `${f.title}: ${f.message}` : f.message,
                summary: f.title || (f.type === 'revision' ? 'Revision Requested' : 'Supervisor Feedback'),
                rawDate: f.createdAt,
                date: f.createdAt ? new Date(f.createdAt).toLocaleDateString() : '',
              }))
          }
        } catch {
          // Ignore if no teacher feedback exists yet
        }
      }

      if (projData?.remarks) {
        formattedFeedback.unshift({
          _id: 'admin-rejection-fb',
          message: `Admin Rejection Feedback: ${projData.remarks}`,
          summary: 'Proposal Rejected',
          rawDate: projData.updatedAt || projData.createdAt,
          date: projData.updatedAt ? new Date(projData.updatedAt).toLocaleDateString() : '',
        })
      }
      if (!ignore) setFeedback(formattedFeedback)

      // 3. Fetch Active Deadlines created by Admin (/api/admin/deadlines)
      if (deadlinesRes.status === 'fulfilled') {
        const rawDeadlines = deadlinesRes.value.data?.deadlines || deadlinesRes.value.data || []
        formattedDeadlines = Array.isArray(rawDeadlines)
          ? rawDeadlines
              .filter((d) => d.status !== 'completed')
              .map((d) => ({
                _id: d._id,
                title: d.title || d.name || '',
                description: d.description || '',
                status: d.status || 'upcoming',
                rawDate: d.dueDate || d.deadline || d.date,
                createdAt: d.updatedAt || d.createdAt,
                date: new Date(d.dueDate || d.deadline || d.date).toLocaleDateString(),
              }))
              .sort((a, b) => new Date(a.rawDate) - new Date(b.rawDate))
          : []
        if (!ignore) setDeadlines(formattedDeadlines)
      }

      // 4. Build Recent Notifications (7-day window for info updates; active deadlines & rejections always shown)
      const now = Date.now()
      const isWithinLast7Days = (dateStr) => {
        if (!dateStr) return true
        return now - new Date(dateStr).getTime() <= SEVEN_DAYS_MS
      }

      const liveNotifications = []
      const supName =
        projData?.supervisorId?.name ||
        (typeof projData?.supervisor === 'object' ? projData?.supervisor?.name : projData?.supervisor)

      if (supName && isWithinLast7Days(projData?.updatedAt)) {
        liveNotifications.push({
          _id: 'notif-sup',
          message: `Supervisor ${supName} has been assigned to your project.`,
          createdAt: projData?.updatedAt || projData?.createdAt,
        })
      }

      // Supervision requests sent / accepted / declined within last 7 days
      if (requestsRes.status === 'fulfilled') {
        const myReqs = Array.isArray(requestsRes.value.data) ? requestsRes.value.data : []
        myReqs
          .filter((r) => isWithinLast7Days(r.updatedAt || r.createdAt))
          .slice(0, 3)
          .forEach((r) => {
            const tName = r.teacherId?.name || 'a supervisor'
            if (r.status === 'pending') {
              liveNotifications.push({
                _id: `notif-req-${r._id}`,
                message: `You sent a supervision request to ${tName}.`,
                createdAt: r.createdAt,
              })
            } else if (r.status === 'accepted') {
              liveNotifications.push({
                _id: `notif-req-acc-${r._id}`,
                message: `${tName} accepted your supervision request.`,
                createdAt: r.updatedAt || r.createdAt,
              })
            } else if (r.status === 'rejected') {
              liveNotifications.push({
                _id: `notif-req-rej-${r._id}`,
                message: `${tName} declined your supervision request${
                  r.message ? `: "${r.message}"` : ''
                }. You may request another supervisor in your department.`,
                createdAt: r.updatedAt || r.createdAt,
              })
            }
          })
      }

      if (projData?.status) {
        const st = projData.status.toLowerCase()
        if (st === 'pending' && isWithinLast7Days(projData.createdAt)) {
          liveNotifications.push({
            _id: `notif-submitted-${projData._id}`,
            message: `Your proposal "${projData.title}" was submitted successfully and is awaiting Admin review.`,
            createdAt: projData.createdAt,
          })
        } else if (st === 'rejected') {
          liveNotifications.push({
            _id: `notif-rejected-${projData._id}`,
            message: `Your proposal "${projData.title}" was rejected by Admin.${
              projData.remarks ? ` Feedback: "${projData.remarks}"` : ''
            }`,
            createdAt: projData.updatedAt || projData.createdAt,
          })
        } else if ((st === 'approved' || st === 'assigned') && isWithinLast7Days(projData.updatedAt)) {
          liveNotifications.push({
            _id: `notif-approved-${projData._id}`,
            message: `Your proposal "${projData.title}" has been approved by Admin!`,
            createdAt: projData.updatedAt || projData.createdAt,
          })
        } else if (st === 'completed' && isWithinLast7Days(projData.updatedAt)) {
          liveNotifications.push({
            _id: `notif-completed-${projData._id}`,
            message: `Your project "${projData.title}" has been marked as completed.`,
            createdAt: projData.updatedAt || projData.createdAt,
          })
        }
      }

      if (
        formattedFeedback.length > 0 &&
        !projData?.remarks &&
        isWithinLast7Days(formattedFeedback[0].rawDate)
      ) {
        liveNotifications.push({
          _id: `notif-fb-${formattedFeedback[0]._id}`,
          message: `New feedback received: "${formattedFeedback[0].message}"`,
          createdAt: formattedFeedback[0].rawDate,
        })
      }

      // Active upcoming & overdue deadlines (with description)
      formattedDeadlines.forEach((dl) => {
        const descPart = dl.description ? ` — ${dl.description}` : ''
        liveNotifications.push({
          _id: `notif-dl-${dl._id}`,
          message:
            dl.status === 'overdue'
              ? `Overdue deadline: ${dl.title}${descPart} (was due ${dl.date}).`
              : `Upcoming deadline: ${dl.title}${descPart} (due ${dl.date}).`,
          createdAt: dl.createdAt,
        })
      })

      // Student Uploaded Files + Admin Templates & Guidelines within the last 7 days
      if (filesRes.status === 'fulfilled') {
        const allFiles = Array.isArray(filesRes.value.data) ? filesRes.value.data : []
        const currentUserId = String(currentUser?._id || currentUser?.id || '')

        allFiles
          .filter((f) => isWithinLast7Days(f.createdAt))
          .forEach((f) => {
            if (
              f.category === 'Submissions' &&
              String(f.uploadedBy?._id || f.uploadedBy || '') === currentUserId
            ) {
              liveNotifications.push({
                _id: `notif-file-stu-${f._id}`,
                message: `Your submission "${f.filename}" was uploaded successfully.`,
                createdAt: f.createdAt,
              })
            } else if (['Guidelines', 'Templates'].includes(f.category)) {
              const label = f.category === 'Guidelines' ? 'guideline' : 'template'
              liveNotifications.push({
                _id: `notif-file-admin-${f._id}`,
                message: `Admin uploaded a new ${label}: "${f.filename}".`,
                createdAt: f.createdAt,
              })
            }
          })
      }

      liveNotifications.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

      if (!ignore) setNotifications(liveNotifications)
    }

    loadDashboardData()
    return () => {
      ignore = true
    }
  }, [currentUser?._id, currentUser?.id])

  const supervisorName =
    project?.supervisorId?.name ||
    (typeof project?.supervisor === 'object' ? project?.supervisor?.name : project?.supervisor) ||
    'Not Assigned'

  // Only match exact "project submission deadline" for Project Overview card
  const mainSubmissionDeadline = deadlines.find((d) => isProjectSubmissionDeadline(d.title))
  const submissionDeadlineText = mainSubmissionDeadline?.date || 'Not set yet'
  const nextDeadlineText = deadlines[0]?.date || 'No Deadline'
  const projectStatusText = project ? formatStatusLabel(project.status) : 'No Proposal'

  return (
    <>
      <div className="bg-gradient-to-r from-indigo-500 to-purple-600 rounded-xl px-5 py-4 text-white shadow-sm">
        <h2 className="text-xl font-bold">Welcome back, {currentUser?.name || 'Student'}</h2>
        <p className="text-sm text-white/80 mt-1">Here's your project overview and recent updates.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<FaProjectDiagram />}
          label="Project Title"
          value={project?.title || 'No Project'}
          bg="#d7e0f6ff"
          iconColor="text-indigo-500"
        />
        <StatCard
          icon={<FaUserTie />}
          label="Supervisor"
          value={supervisorName}
          bg="#f1e5d6ff"
          iconColor="text-orange-400"
        />
        <StatCard
          icon={<BsCalendarX />}
          label="Next Deadline"
          value={nextDeadlineText}
          bg="#f4d5d5ff"
          iconColor="text-red-400"
        />
        <StatCard
          icon={<MdFeedback />}
          label="Recent Feedback"
          value={feedback[0]?.summary || 'No feedback yet'}
          bg="#daeee0ff"
          iconColor="text-green-500"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BaseCard title="Project Overview">
          {[
            { label: 'Title', value: project?.title || 'N/A' },
            { label: 'Description', value: project?.description || 'No description provided' },
            { label: 'Status', value: projectStatusText },
            { label: 'Submission Deadline', value: submissionDeadlineText },
          ].map(({ label, value }) => (
            <div key={label} className="mb-3">
              <p className="text-[11px] text-slate-400 font-medium">{label}</p>
              <p className="text-sm text-slate-700 font-semibold">{value}</p>
            </div>
          ))}
        </BaseCard>

        <BaseCard title="Latest Feedback">
          {feedback.length === 0 ? (
            <EmptyState icon={<FaComments />} message="No feedback available yet." />
          ) : (
            feedback.slice(0, 3).map((f) => (
              <div key={f._id} className="border-b border-slate-100 pb-3 mb-3 last:border-0 last:mb-0">
                <p className="text-sm text-slate-700">{f.message}</p>
                <span className="text-[11px] text-slate-400">{f.date}</span>
              </div>
            ))
          )}
        </BaseCard>

        <BaseCard title="Upcoming Deadlines">
          {deadlines.length === 0 ? (
            <EmptyState icon={<BsClock />} message="No upcoming deadlines yet." />
          ) : (
            deadlines.map((d) => (
              <div key={d._id} className="flex justify-between items-center border-b border-slate-100 py-2 last:border-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-700">{d.title}</span>
                  {d.status === 'overdue' && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-600">
                      Overdue
                    </span>
                  )}
                </div>
                <span className={`text-xs font-semibold ${d.status === 'overdue' ? 'text-red-500' : 'text-indigo-500'}`}>
                  {d.date}
                </span>
              </div>
            ))
          )}
        </BaseCard>

        <BaseCard title="Recent Notifications">
          {notifications.length === 0 ? (
            <EmptyState icon={<FaBell />} message="No recent notifications." />
          ) : (
            notifications.slice(0, 5).map((n) => (
              <div key={n._id} className="flex items-start gap-3 border-b border-slate-100 py-2 last:border-0">
                <span className="w-2 h-2 rounded-full bg-indigo-500 mt-1.5 shrink-0" />
                <span className="text-sm text-slate-700">{n.message}</span>
              </div>
            ))
          )}
        </BaseCard>
      </div>
      <ChatWidget />
    </>
  )
}

export default StudentDashboard
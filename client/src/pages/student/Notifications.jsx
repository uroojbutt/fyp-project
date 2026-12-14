import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  FaCheckDouble,
  FaRegBell,
  FaRegCheckCircle,
  FaRegClock,
  FaRegCommentDots,
  FaTimes,
  FaExclamationCircle,
} from 'react-icons/fa'
import api from '../../api/axios'
import { timeAgo } from '../../utils/format-date'
import BaseCard from '../../components/base-card/BaseCard'
import StatCard from '../../components/stat-card/StatCard'
import EmptyState from '../../components/empty-state/EmptyState'
import ChatWidget from '../../components/chat-widget/ChatWidget'

const TYPE_META = {
  feedback: { label: 'Feedback', icon: FaRegCommentDots, tone: 'bg-blue-50 text-blue-600' },
  approval: { label: 'Approval', icon: FaRegCheckCircle, tone: 'bg-green-50 text-green-600' },
  deadline: { label: 'Deadline', icon: FaRegClock, tone: 'bg-amber-50 text-amber-600' },
  system: { label: 'System', icon: FaRegBell, tone: 'bg-slate-100 text-slate-500' },
}

const DAY_MS = 86_400_000

const getCurrentUserId = () => {
  try {
    const u = JSON.parse(localStorage.getItem('user') || '{}')
    return u?._id || u?.id || 'guest'
  } catch {
    return 'guest'
  }
}

const getStorageKey = (suffix) => `fyp_notif_${suffix}_${getCurrentUserId()}`

const loadStoredSet = (key) => {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '[]')
    return new Set(Array.isArray(raw) ? raw : [])
  } catch {
    return new Set()
  }
}

const saveStoredSet = (key, set) => {
  try {
    localStorage.setItem(key, JSON.stringify([...set]))
  } catch {
    // Ignore storage quota errors
  }
}

const getStartOfCurrentWeek = () => {
  const d = new Date()
  const day = d.getDay() // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? 6 : day - 1
  d.setDate(d.getDate() - diffToMonday)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

const groupByDay = (list) => {
  const today = new Date().toDateString()
  const groups = { Today: [], Earlier: [] }
  list.forEach((n) =>
    (new Date(n.createdAt).toDateString() === today ? groups.Today : groups.Earlier).push(n)
  )
  return Object.entries(groups).filter(([, group]) => group.length > 0)
}

const Skeleton = () => (
  <div className="space-y-3" aria-hidden="true">
    {[0, 1, 2, 3].map((i) => (
      <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
    ))}
  </div>
)

const buildLiveNotifications = async () => {
  const [projRes, reqRes, deadlinesRes, filesRes] = await Promise.allSettled([
    api.get('/projects/my'),
    api.get('/requests/my'),
    api.get('/admin/deadlines'),
    api.get('/files'),
  ])

  const readSet = loadStoredSet(getStorageKey('read'))
  const dismissedSet = loadStoredSet(getStorageKey('dismissed'))
  const list = []
  const now = Date.now()

  const rawProj =
    projRes.status === 'fulfilled'
      ? projRes.value.data?.project || projRes.value.data
      : null
  const projects = Array.isArray(rawProj) ? rawProj : rawProj ? [rawProj] : []
  const latest = projects[0]

  // 1. Project Proposal Lifecycle (Submitted, Approved, Rejected, Completed, Assigned)
  if (latest) {
    const st = latest.status?.toLowerCase()

    // Proposal Submitted confirmation
    list.push({
      id: `proj-submitted-${latest._id}`,
      type: 'system',
      priority: 'low',
      title: 'Proposal submitted successfully',
      description: `Your proposal "${latest.title}" was submitted for Admin review.`,
      createdAt: latest.createdAt,
      link: '/student/supervisor',
    })

    if (st === 'approved' || st === 'assigned') {
      list.push({
        id: `proj-approved-${latest._id}`,
        type: 'approval',
        priority: 'normal',
        title: 'Proposal approved by Admin',
        description: `Your proposal "${latest.title}" has been approved. You can request a supervisor in your department.`,
        createdAt: latest.updatedAt || latest.createdAt,
        link: '/student/supervisor',
      })
    } else if (st === 'rejected') {
      list.push({
        id: `proj-rejected-${latest._id}`,
        type: 'feedback',
        priority: 'high',
        title: 'Proposal rejected — Revision required',
        description: latest.remarks
          ? `Admin feedback: "${latest.remarks}"`
          : `Your proposal "${latest.title}" was rejected by Admin. Please revise and resubmit.`,
        createdAt: latest.updatedAt || latest.createdAt,
        link: '/student/feedback',
      })
    } else if (st === 'completed') {
      list.push({
        id: `proj-completed-${latest._id}`,
        type: 'approval',
        priority: 'normal',
        title: 'Project marked as completed',
        description: `Congratulations! Your project "${latest.title}" has been marked completed.`,
        createdAt: latest.updatedAt || latest.createdAt,
        link: '/student/dashboard',
      })
    }

    if (latest.supervisorId?.name) {
      list.push({
        id: `sup-assigned-${latest._id}-${latest.supervisorId._id || ''}`,
        type: 'approval',
        priority: 'normal',
        title: 'Supervisor assigned',
        description: `${latest.supervisorId.name} is now assigned as your supervisor for "${latest.title}".`,
        createdAt: latest.updatedAt || latest.createdAt,
        link: '/student/supervisor',
      })
    }

    // 2. Supervisor Feedback on Reports, Code & Revisions
    try {
      const fbRes = await api.get(`/files/feedback/${latest._id}`)
      const feedbacks = fbRes.data?.feedbacks || fbRes.data?.feedback || []
      feedbacks.forEach((f) => {
        const isRevision = f.type === 'revision' || f.type === 'negative'
        list.push({
          id: `fb-${f._id}`,
          type: 'feedback',
          priority: isRevision ? 'high' : 'normal',
          title: f.title || (isRevision ? 'Revision requested by supervisor' : 'Positive feedback from supervisor'),
          description: `${f.teacherId?.name ? `${f.teacherId.name}: ` : ''}${f.message}`,
          createdAt: f.createdAt,
          link: '/student/feedback',
        })
      })
    } catch {
      // Ignore if no feedback records yet
    }
  }

  // 3. Supervision Requests (Sent, Accepted, Rejected)
  if (reqRes.status === 'fulfilled') {
    const requests = Array.isArray(reqRes.value.data) ? reqRes.value.data : []
    requests.forEach((r) => {
      const teacherName = r.teacherId?.name || 'Supervisor'

      // Request sent confirmation
      list.push({
        id: `req-sent-${r._id}`,
        type: 'system',
        priority: 'low',
        title: `Supervision request sent to ${teacherName}`,
        description: `Your supervision request to ${teacherName} was sent successfully.`,
        createdAt: r.createdAt,
        link: '/student/supervisor',
      })

      if (r.status === 'accepted') {
        list.push({
          id: `req-accepted-${r._id}`,
          type: 'approval',
          priority: 'normal',
          title: `${teacherName} accepted your supervision request`,
          description: `${teacherName} is now your assigned project supervisor.`,
          createdAt: r.updatedAt || r.createdAt,
          link: '/student/supervisor',
        })
      } else if (r.status === 'rejected') {
        list.push({
          id: `req-rejected-${r._id}`,
          type: 'feedback',
          priority: 'high',
          title: `${teacherName} declined your supervision request`,
          description: r.message
            ? `Feedback: "${r.message}" — You can request another supervisor in your department.`
            : `${teacherName} declined your request. Your proposal remains approved—select another supervisor in your department.`,
          createdAt: r.updatedAt || r.createdAt,
          link: '/student/supervisor',
        })
      }
    })
  }

  // 4. Deadlines (Upcoming, Due < 48h High Priority, Overdue High Priority, Completed)
  if (deadlinesRes.status === 'fulfilled') {
    const deadlines = Array.isArray(deadlinesRes.value.data) ? deadlinesRes.value.data : []
    deadlines.forEach((d) => {
      const dueTime = new Date(d.dueDate).getTime()
      const dueStr = new Date(d.dueDate).toLocaleDateString()
      const isCompleted = d.status === 'completed'
      const isOverdue = d.status === 'overdue'
      const isDueSoon = !isCompleted && !isOverdue && dueTime - now <= 2 * DAY_MS

      if (isCompleted) {
        list.push({
          id: `dl-done-${d._id}`,
          type: 'deadline',
          priority: 'low',
          title: `Deadline completed: ${d.title}`,
          description: `Admin marked "${d.title}" (due ${dueStr}) as completed.`,
          createdAt: d.updatedAt || d.createdAt,
          link: '/student/upload',
        })
      } else if (isOverdue) {
        list.push({
          id: `dl-overdue-${d._id}`,
          type: 'deadline',
          priority: 'high',
          title: `Overdue deadline: ${d.title}`,
          description: `Due date (${dueStr}) has passed. Submit your file immediately before Admin closes submissions.`,
          createdAt: d.updatedAt || d.createdAt,
          link: '/student/upload',
        })
      } else {
        list.push({
          id: `dl-upcoming-${d._id}`,
          type: 'deadline',
          priority: isDueSoon ? 'high' : 'normal',
          title: isDueSoon ? `Urgent deadline: ${d.title}` : `Upcoming deadline: ${d.title}`,
          description: `${d.description ? `${d.description} · ` : ''}Due on ${dueStr}.`,
          createdAt: d.updatedAt || d.createdAt,
          link: '/student/upload',
        })
      }
    })
  }

  // 5. Files (Admin Guidelines/Templates + Student's own uploaded files)
  if (filesRes.status === 'fulfilled') {
    const allFiles = Array.isArray(filesRes.value.data) ? filesRes.value.data : []
    const currentUserId = String(getCurrentUserId())

    allFiles.forEach((f) => {
      if (['Guidelines', 'Templates'].includes(f.category)) {
        const label = f.category === 'Guidelines' ? 'Guideline' : 'Template'
        list.push({
          id: `file-admin-${f._id}`,
          type: 'system',
          priority: 'low',
          title: `New ${label}: ${f.filename}`,
          description: f.description
            ? `${f.description} — Click to view and download.`
            : `Admin uploaded a new ${label.toLowerCase()}. Click to download.`,
          createdAt: f.createdAt,
          link: '/student/upload',
        })
      } else if (
        f.category === 'Submissions' &&
        String(f.uploadedBy?._id || f.uploadedBy || '') === currentUserId
      ) {
        list.push({
          id: `file-stu-${f._id}`,
          type: 'system',
          priority: 'low',
          title: `File uploaded: ${f.filename}`,
          description: `Your submission "${f.filename}" was uploaded successfully.`,
          createdAt: f.createdAt,
          link: '/student/upload',
        })
      }
    })
  }

  return list
    .filter((n) => !dismissedSet.has(n.id))
    .map((n) => ({ ...n, read: readSet.has(n.id) }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

const Notifications = () => {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await buildLiveNotifications()
      setItems(data)
    } catch (err) {
      setError(err.message || 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let isMounted = true

    buildLiveNotifications()
      .then((data) => {
        if (isMounted) setItems(data)
      })
      .catch((err) => {
        if (isMounted) setError(err.message || 'Failed to load notifications')
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const unreadCount = items.filter((n) => !n.read).length
  const highPriorityCount = items.filter((n) => n.priority === 'high').length
  const weekStart = useMemo(() => getStartOfCurrentWeek(), [])
  const thisWeekCount = items.filter((n) => new Date(n.createdAt).getTime() >= weekStart).length

  const stats = [
    { label: 'Total', value: items.length, icon: <FaRegBell />, bg: '#d2e3f9ff', iconColor: 'text-blue-600' },
    { label: 'Unread', value: unreadCount, icon: <FaExclamationCircle />, bg: '#f9c9bbff', iconColor: 'text-red-600' },
    {
      label: 'High Priority',
      value: highPriorityCount,
      icon: <FaRegClock />,
      bg: '#fef9bdff',
      iconColor: 'text-amber-600',
    },
    {
      label: 'This Week',
      value: thisWeekCount,
      icon: <FaRegCheckCircle />,
      bg: '#c8fad7ff',
      iconColor: 'text-green-600',
    },
  ]

  const groups = useMemo(() => groupByDay(items), [items])

  const markRead = (id) => {
    const readSet = loadStoredSet(getStorageKey('read'))
    readSet.add(id)
    saveStoredSet(getStorageKey('read'), readSet)
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
  }

  const markAllRead = () => {
    const readSet = loadStoredSet(getStorageKey('read'))
    items.forEach((n) => readSet.add(n.id))
    saveStoredSet(getStorageKey('read'), readSet)
    setItems((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  const dismiss = (id) => {
    const dismissedSet = loadStoredSet(getStorageKey('dismissed'))
    dismissedSet.add(id)
    saveStoredSet(getStorageKey('dismissed'), dismissedSet)
    setItems((prev) => prev.filter((n) => n.id !== id))
  }

  const open = (n) => {
    markRead(n.id)
    if (n.link) navigate(n.link)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">Notifications</h1>
          <p className="mt-1 text-sm text-slate-400">
            Feedback, approvals, and deadline reminders for your project.
          </p>
        </div>
        <button
          type="button"
          onClick={markAllRead}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-600 px-3 py-1.5 text-sm font-medium text-blue-600 hover:bg-blue-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-transparent cursor-pointer"
        >
          <FaCheckDouble aria-hidden="true" /> Mark all as read
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      {loading ? (
        <Skeleton />
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          Could not load notifications: {error}.{' '}
          <button type="button" onClick={reload} className="font-medium underline">
            Try again
          </button>
        </div>
      ) : groups.length === 0 ? (
        <BaseCard title="Notifications">
          <EmptyState icon={<FaRegBell />} message="No notifications found" />
        </BaseCard>
      ) : (
        groups.map(([label, list]) => (
          <BaseCard key={label} title={label}>
            <ul className="divide-y divide-slate-100">
              {list.map((n) => {
                const { icon: Icon, tone } = TYPE_META[n.type] ?? TYPE_META.system
                return (
                  <li key={n.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => open(n)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 cursor-pointer"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${tone}`}
                        aria-hidden="true"
                      >
                        <Icon />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span
                            className={`truncate text-sm ${
                              n.read ? 'text-slate-600' : 'font-semibold text-slate-800'
                            }`}
                          >
                            {n.title}
                          </span>
                          {n.priority === 'high' && (
                            <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600">
                              High Priority
                            </span>
                          )}
                          {!n.read && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600">
                              <span className="sr-only">Unread</span>
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-slate-400">{n.description}</span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{timeAgo(n.createdAt)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => dismiss(n.id)}
                      aria-label={`Dismiss: ${n.title}`}
                      className="rounded-lg p-2 text-slate-300 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                    >
                      <FaTimes />
                    </button>
                  </li>
                )
              })}
            </ul>
            <ChatWidget />
          </BaseCard>
        ))
      )}
    </div>
  )
}

export default Notifications
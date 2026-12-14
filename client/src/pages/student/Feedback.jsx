import { useEffect, useState } from 'react'
import {
  FaRegCommentDots,
  FaRegCheckCircle,
  FaExclamationTriangle,
  FaRegComment,
  FaRegCalendarAlt,
} from 'react-icons/fa'
import api from '../../api/axios'
import { formatDate, timeAgo } from '../../utils/format-date'
import BaseCard from '../../components/base-card/BaseCard'
import StatCard from '../../components/stat-card/StatCard'
import EmptyState from '../../components/empty-state/EmptyState'
import StatusBadge from '../../components/status-badge/StatusBadge'
import ChatWidget from '../../components/chat-widget/ChatWidget'

const STATUS = {
  approved: { label: 'Approved', tone: 'green', icon: FaRegCheckCircle, iconColor: 'text-green-500' },
  changes_requested: {
    label: 'Changes requested',
    tone: 'amber',
    icon: FaExclamationTriangle,
    iconColor: 'text-amber-500',
  },
  comment: { label: 'Comment', tone: 'blue', icon: FaRegCommentDots, iconColor: 'text-blue-500' },
}

const getInitials = (name = 'Admin') =>
  name
    .replace(/^Dr\.?\s+/i, '')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

const FeedbackItem = ({ item, onMarkRead }) => {
  const { label, tone, icon: StatusIcon, iconColor } = STATUS[item.status] ?? STATUS.comment

  return (
    <BaseCard
      title={
        <span className="flex items-center gap-2">
          <StatusIcon className={`text-base ${iconColor}`} aria-hidden="true" />
          {item.submission}
        </span>
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-700"
            aria-hidden="true"
          >
            {getInitials(item.supervisor)}
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-800">{item.supervisor}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
              <FaRegCalendarAlt aria-hidden="true" />
              {formatDate(item.createdAt)} · {timeAgo(item.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!item.read && (
            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-medium text-white">
              New
            </span>
          )}
          <StatusBadge tone={tone}>{label}</StatusBadge>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-600">{item.message}</p>

      {!item.read && (
        <div className="mt-4 flex items-center gap-4">
          <button
            type="button"
            onClick={() => onMarkRead(item.id)}
            className="text-sm font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Mark as read
          </button>
        </div>
      )}
    </BaseCard>
  )
}

const Skeleton = () => (
  <div className="space-y-4" aria-hidden="true">
    {[0, 1].map((i) => (
      <div key={i} className="h-36 animate-pulse rounded-xl bg-slate-100" />
    ))}
  </div>
)

const fetchFeedbackItems = async () => {
  const [projRes, reqRes] = await Promise.allSettled([
    api.get('/projects/my'),
    api.get('/requests/my'),
  ])

  const rawProj =
    projRes.status === 'fulfilled'
      ? projRes.value.data?.project || projRes.value.data
      : null
  const activeProj = Array.isArray(rawProj) ? rawProj[0] : rawProj

  const items = []

  // 1. Admin Proposal Rejection Feedback
  if (activeProj?.status === 'rejected' && activeProj?.remarks) {
    items.push({
      id: `admin-reject-${activeProj._id}`,
      submission: `Proposal Rejected: ${activeProj.title}`,
      supervisor: 'System Admin',
      status: 'changes_requested',
      message: activeProj.remarks,
      createdAt: activeProj.updatedAt || activeProj.createdAt,
      read: false,
    })
  }

  // 2. Supervisor Report, Code & Project Feedback (/api/files/feedback/:projectId)
  if (activeProj?._id) {
    try {
      const fbRes = await api.get(`/files/feedback/${activeProj._id}`)
      const rawFb = fbRes.data?.feedbacks || fbRes.data?.feedback || []
      rawFb.forEach((f) => {
        items.push({
          id: f._id,
          submission: f.title || activeProj.title,
          supervisor: f.teacherId?.name || 'Supervisor',
          status: f.type === 'positive' ? 'approved' : 'changes_requested',
          message: f.message,
          createdAt: f.createdAt,
          read: false,
        })
      })
    } catch {
      // No feedback records yet
    }
  }

  // 3. Fallback: Any declined supervision requests not already logged in Feedback
  if (reqRes.status === 'fulfilled') {
    const reqs = Array.isArray(reqRes.value.data) ? reqRes.value.data : []
    reqs
      .filter((r) => r.status === 'rejected')
      .forEach((r) => {
        const alreadyInFb = items.some((it) =>
          it.submission.includes(`Declined by ${r.teacherId?.name}`)
        )
        if (!alreadyInFb) {
          items.push({
            id: `req-reject-${r._id}`,
            submission: `Supervision Request Declined by ${r.teacherId?.name || 'Supervisor'}`,
            supervisor: r.teacherId?.name || 'Supervisor',
            status: 'changes_requested',
            message:
              r.message ||
              'Your supervision request was declined. You may request another supervisor in your department.',
            createdAt: r.updatedAt || r.createdAt,
            read: false,
          })
        }
      })
  }

  return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

const Feedback = () => {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadAllFeedback = async () => {
    setLoading(true)
    setError('')
    try {
      const combined = await fetchFeedbackItems()
      setItems(combined)
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to load feedback')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let isMounted = true

    fetchFeedbackItems()
      .then((combined) => {
        if (isMounted) setItems(combined)
      })
      .catch((err) => {
        if (isMounted) setError(err.response?.data?.message || err.message || 'Failed to load feedback')
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [])

  const unreadCount = items.filter((f) => !f.read).length

  const stats = [
    {
      label: 'Total Feedback',
      value: items.length,
      icon: <FaRegComment />,
      bg: '#dae7f8ff',
      iconColor: 'text-blue-600',
    },
    {
      label: 'Positive',
      value: items.filter((f) => f.status === 'approved').length,
      icon: <FaRegCheckCircle />,
      bg: '#d4f8dfff',
      iconColor: 'text-green-600',
    },
    {
      label: 'Needs Revision',
      value: items.filter((f) => f.status === 'changes_requested').length,
      icon: <FaExclamationTriangle />,
      bg: '#f8cfb3ff',
      iconColor: 'text-amber-600',
    },
  ]

  const markRead = (id) =>
    setItems((prev) => prev.map((f) => (f.id === id ? { ...f, read: true } : f)))

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-slate-800">Feedback</h1>
        <p className="mt-1 text-sm text-slate-400">
          Comments from Admin and your supervisor on your proposal, reports, and code.
          {unreadCount > 0 && ` ${unreadCount} unread.`}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      {loading ? (
        <Skeleton />
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          Could not load feedback: {error}.{' '}
          <button type="button" onClick={loadAllFeedback} className="font-medium underline">
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <BaseCard title="Feedback">
          <EmptyState icon={<FaRegCommentDots />} message="No feedback received yet" />
          <ChatWidget />
        </BaseCard>
      ) : (
        items.map((item) => (
          <FeedbackItem key={item.id} item={item} onMarkRead={markRead} />
        ))
      )}
    </div>
  )
}

export default Feedback
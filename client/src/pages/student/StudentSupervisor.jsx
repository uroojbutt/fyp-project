import { useEffect, useState } from 'react'
import api from '../../api/axios'
import BaseCard from '../../components/base-card/BaseCard'
import SupervisorRecommendation from '../../components/supervisor-recommendation/SupervisorRecommendation'
import ChatWidget from '../../components/chat-widget/ChatWidget'

const statusStyles = {
  Pending: 'bg-yellow-100 text-yellow-700',
  Approved: 'bg-green-100 text-green-700',
  Assigned: 'bg-indigo-100 text-indigo-700',
  Completed: 'bg-emerald-100 text-emerald-700',
  Rejected: 'bg-red-100 text-red-600',
}

function formatStatus(status) {
  if (!status) return 'Pending'
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase()
}

function formatDate(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const day = d.getDate()
  const suffix =
    day % 10 === 1 && day !== 11 ? 'st'
      : day % 10 === 2 && day !== 12 ? 'nd'
        : day % 10 === 3 && day !== 13 ? 'rd'
          : 'th'
  const month = d.toLocaleString('en-GB', { month: 'long' })
  return `${day}${suffix} ${month} ${d.getFullYear()}`
}

const isProjectSubmissionDeadline = (title = '') =>
  title.trim().toLowerCase() === 'project submission deadline'

function Avatar({ name = '' }) {
  const letter = name.replace(/^(Dr|Prof|Mr|Ms)\.?\s*/i, '').charAt(0) || 'S'
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-semibold text-slate-600">
      {letter}
    </div>
  )
}

function Divider() {
  return <div className="-mt-3 mb-4 border-b border-slate-100" />
}

function Label({ children }) {
  return <p className="text-xs text-slate-500 uppercase mb-1">{children}</p>
}

export default function StudentSupervisor() {
  const [project, setProject] = useState(null)
  const [projectSubmissionDeadline, setProjectSubmissionDeadline] = useState(null)
  const [supervisors, setSupervisors] = useState([])
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)

  const [modalSupervisor, setModalSupervisor] = useState(null)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState({ type: '', text: '' })

  const loadData = async () => {
    try {
      const [projRes, teachersRes, reqRes, dlRes] = await Promise.allSettled([
        api.get('/projects/my'),
        api.get('/requests/teachers'),
        api.get('/requests/my'),
        api.get('/admin/deadlines'),
      ])

      if (projRes.status === 'fulfilled') {
        const raw = projRes.value.data?.project || projRes.value.data
        setProject(Array.isArray(raw) ? raw[0] : raw || null)
      }

      if (teachersRes.status === 'fulfilled') {
        setSupervisors(Array.isArray(teachersRes.value.data) ? teachersRes.value.data : [])
      }

      if (reqRes.status === 'fulfilled') {
        setRequests(Array.isArray(reqRes.value.data) ? reqRes.value.data : [])
      }

      if (dlRes.status === 'fulfilled') {
        const rawDl = dlRes.value.data?.deadlines || dlRes.value.data || []
        const list = Array.isArray(rawDl) ? rawDl : []
        const mainDl = list.find(
          (d) =>
            d.status !== 'completed' &&
            isProjectSubmissionDeadline(d.title || d.name || '')
        )
        setProjectSubmissionDeadline(mainDl?.dueDate || mainDl?.deadline || mainDl?.date || null)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const assignedSupervisor =
    project?.supervisorId && typeof project.supervisorId === 'object'
      ? project.supervisorId
      : null

  const pendingRequest = requests.find((r) => r.status === 'pending')
  const latestRejectedRequest =
    !pendingRequest && !assignedSupervisor
      ? requests.find((r) => r.status === 'rejected')
      : null

  const isApproved = project?.status?.toLowerCase() === 'approved'
  const canRequest = Boolean(isApproved && !assignedSupervisor && !pendingRequest)

  const openModal = (s) => {
    if (!canRequest) return
    setFeedbackMsg({ type: '', text: '' })
    setMessage('')
    setModalSupervisor(s)
  }

  const closeModal = () => {
    if (sending) return
    setModalSupervisor(null)
    setMessage('')
  }

  const handleSend = async () => {
    if (!modalSupervisor || !canRequest) return
    setSending(true)
    setFeedbackMsg({ type: '', text: '' })
    try {
      await api.post('/requests/send', {
        teacherId: modalSupervisor._id,
        message: message.trim(),
      })
      setModalSupervisor(null)
      setMessage('')
      setFeedbackMsg({
        type: 'success',
        text: `Supervision request sent to ${modalSupervisor.name}.`,
      })
      await loadData()
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text: err.response?.data?.message || 'Failed to send supervision request.',
      })
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Loading supervisor & project details...</p>
  }

  const formattedProjectStatus = formatStatus(project?.status)

  return (
    <div className="flex flex-col gap-6">
      <BaseCard title="Current Supervisor">
        <Divider />
        {assignedSupervisor ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Avatar name={assignedSupervisor.name} />
              <div>
                <h4 className="text-sm font-semibold text-slate-700">{assignedSupervisor.name}</h4>
                <p className="text-xs text-slate-500">
                  {assignedSupervisor.dept || 'Department Supervisor'}
                  {assignedSupervisor.email ? ` • ${assignedSupervisor.email}` : ''}
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Assigned
            </span>
          </div>
        ) : (
          <div className="text-center py-4">
            <p className="text-sm text-slate-500 mb-4">Supervisor not assigned yet.</p>
            {project && project.status?.toLowerCase() !== 'rejected' && (
              <SupervisorRecommendation
                projectId={project._id}
                canRequest={canRequest}
                onRequest={openModal}
              />
            )}
          </div>
        )}
      </BaseCard>

      <BaseCard title="Project Details">
        <Divider />
        {!project ? (
          <p className="text-sm text-slate-500 text-center py-6">
            No project proposal submitted yet. Submit a proposal first to request a supervisor.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <Label>Project Title</Label>
                <p className="text-sm font-semibold text-slate-700">{project.title}</p>
              </div>
              <div>
                <Label>Deadline</Label>
                <p className="text-sm font-semibold text-slate-700">
                  {formatDate(projectSubmissionDeadline || project.deadline) ?? 'Not set yet'}
                </p>
              </div>
              <div>
                <Label>Status</Label>
                <span
                  className={`inline-block text-xs font-semibold px-3 py-1 rounded-full ${statusStyles[formattedProjectStatus] ?? 'bg-slate-100 text-slate-600'
                    }`}
                >
                  {formattedProjectStatus}
                </span>
              </div>
              <div>
                <Label>Created</Label>
                <p className="text-sm font-semibold text-slate-700">{formatDate(project.createdAt)}</p>
              </div>
            </div>

            <div className="mt-5">
              <Label>Description</Label>
              <p className="text-sm text-slate-600 leading-relaxed">{project.description}</p>
            </div>
          </>
        )}
        <ChatWidget />
      </BaseCard>

      <BaseCard title="Available Supervisors">
        <p className="text-xs text-slate-500 -mt-3 mb-4 pb-4 border-b border-slate-100">
          Browse and request supervision from faculty members in your department
        </p>

        {feedbackMsg.text && (
          <div
            className={`mb-4 rounded-xl px-4 py-3 text-xs font-medium border ${feedbackMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
          >
            {feedbackMsg.text}
          </div>
        )}

        {!assignedSupervisor && !isApproved && (
          <div className="mb-4 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-800">
            {!project
              ? 'Submit a project proposal and wait for Admin approval before requesting a supervisor.'
              : `Your project status is currently "${formattedProjectStatus}". You can request a supervisor only after Admin approves your proposal.`}
          </div>
        )}

        {pendingRequest && !assignedSupervisor && (
          <div className="mb-4 rounded-xl bg-indigo-50 border border-indigo-200 px-4 py-3 text-xs text-indigo-800">
            You currently have a pending supervision request with{' '}
            <span className="font-semibold">{pendingRequest.teacherId?.name || 'a supervisor'}</span>.
            You can only request one supervisor at a time.
          </div>
        )}

        {latestRejectedRequest && (
          <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700">
            Your previous request to{' '}
            <span className="font-semibold">{latestRejectedRequest.teacherId?.name || 'a supervisor'}</span>{' '}
            was declined{latestRejectedRequest.message ? ` ("${latestRejectedRequest.message}")` : ''}. Your project remains approved — you may now request another supervisor in your department.
          </div>
        )}

        {supervisors.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">
            No supervisors available in your department yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {supervisors.map((s) => {
              const isThisPending =
                pendingRequest && String(pendingRequest.teacherId?._id || pendingRequest.teacherId) === String(s._id)
              const wasRejectedByThis = requests.some(
                (r) =>
                  r.status === 'rejected' &&
                  String(r.teacherId?._id || r.teacherId) === String(s._id)
              )

              let buttonLabel = 'Request Supervisor'
              if (assignedSupervisor && String(assignedSupervisor._id) === String(s._id)) {
                buttonLabel = 'Assigned Supervisor'
              } else if (isThisPending) {
                buttonLabel = 'Request Sent (Pending)'
              } else if (wasRejectedByThis) {
                buttonLabel = 'Declined — Request Again'
              }

              return (
                <div key={s._id} className="border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center gap-3 mb-4">
                    <Avatar name={s.name} />
                    <div>
                      <h4 className="text-sm font-semibold text-slate-700">{s.name}</h4>
                      <p className="text-xs text-slate-500">{s.dept}</p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">Email</p>
                  <p className="text-sm text-slate-700 mb-3 break-all">{s.email}</p>

                  <p className="text-xs text-slate-400">Expertise</p>
                  <p className="text-sm text-slate-700 mb-4">{s.expertise || 'General Supervision'}</p>

                  <button
                    type="button"
                    onClick={() => openModal(s)}
                    disabled={!canRequest}
                    className="w-full bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold py-2 rounded-lg transition cursor-pointer"
                  >
                    {buttonLabel}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </BaseCard>

      {/* Request Supervision modal */}
      {modalSupervisor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-title"
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 id="request-title" className="text-base font-semibold text-slate-800">
                Request Supervision
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="text-xl leading-none text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600 mb-5">
              <span className="font-semibold text-slate-800">{modalSupervisor.name}</span>
              {modalSupervisor.dept ? ` • ${modalSupervisor.dept}` : ''}
            </div>

            <label htmlFor="request-message" className="block text-sm font-medium text-slate-700 mb-2">
              Message to Supervisor
            </label>
            <textarea
              id="request-message"
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Introduce yourself and explain your project idea..."
              className="w-full resize-none rounded-lg border border-indigo-500 p-3 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />

            <div className="flex justify-end gap-3 mt-5 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={closeModal}
                className="text-sm font-semibold text-indigo-500 border border-indigo-500 rounded-lg px-5 py-2 hover:bg-indigo-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSend}
                disabled={!message.trim() || sending}
                className="bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2 rounded-lg transition cursor-pointer"
              >
                {sending ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
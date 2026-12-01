import { useEffect, useState, useMemo } from 'react'
import api from '../../api/axios'
import Toast from '../../components/toast/ToastMsg'
import ConfirmDialog from '../../components/confirm-dialogue/ConfirmDialogue'

const TOAST_DURATION = 3000
const STATUSES = ['pending', 'accepted', 'rejected']

const STATUS_STYLES = {
  pending: 'bg-amber-100 text-amber-700',
  accepted: 'bg-emerald-100 text-emerald-700',
  rejected: 'bg-red-100 text-red-700',
}

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'

const getBlockReason = (r) => {
  if (r.supervisorAssigned) return 'Supervisor already assigned'
  if (r.projectStatus !== 'approved') return `Project proposal ${r.projectStatus || 'pending'}`
  return null
}

const cardTint = (r) => {
  if (r.status !== 'pending') return 'bg-white border-gray-100'
  if (r.supervisorAssigned) return 'bg-sky-50 border-sky-200'
  if (r.projectStatus !== 'approved') return 'bg-amber-50 border-amber-200'
  return 'bg-white border-gray-100'
}

export default function PendingRequests() {
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [accepting, setAccepting] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [rejectFeedback, setRejectFeedback] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (msg, success = true) => {
    setToast({ msg, success })
    setTimeout(() => setToast(null), TOAST_DURATION)
  }

  const loadRequests = async () => {
    try {
      const { data } = await api.get('/requests/teacher')
      setRequests(Array.isArray(data) ? data : [])
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to load requests', false)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let ignore = false

    const fetchInitialRequests = async () => {
      try {
        const { data } = await api.get('/requests/teacher')
        if (!ignore) {
          setRequests(Array.isArray(data) ? data : [])
        }
      } catch (err) {
        if (!ignore) {
          setToast({
            msg: err.response?.data?.message || 'Failed to load requests',
            success: false,
          })
          setTimeout(() => setToast(null), TOAST_DURATION)
        }
      } finally {
        if (!ignore) setLoading(false)
      }
    }

    fetchInitialRequests()
    return () => {
      ignore = true
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return requests.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (!q || r.studentName?.toLowerCase().includes(q) || r.projectTitle?.toLowerCase().includes(q))
    )
  }, [requests, search, status])

  const confirmAccept = async () => {
    if (!accepting) return
    setActionLoading(true)
    try {
      await api.put('/requests/respond', {
        requestId: accepting._id,
        action: 'accepted',
      })
      showToast('Request accepted — student assigned to you', true)
      setAccepting(null)
      await loadRequests()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to accept request', false)
    } finally {
      setActionLoading(false)
    }
  }

  const confirmReject = async () => {
    if (!rejecting) return
    setActionLoading(true)
    try {
      await api.put('/requests/respond', {
        requestId: rejecting._id,
        action: 'rejected',
        feedback: rejectFeedback.trim(),
      })
      showToast('Request rejected and feedback sent to student', true)
      setRejecting(null)
      setRejectFeedback('')
      await loadRequests()
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to reject request', false)
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header + search + filter */}
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h1 className="text-lg font-semibold text-gray-800">Pending Supervision Requests</h1>
        <p className="text-sm text-gray-500">Review and respond to student supervision requests</p>

        <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col sm:flex-row gap-4 sm:items-end">
          <div className="flex-1">
            <label className="text-sm font-medium text-gray-700">Search Requests</label>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by student name or project title..."
              className="w-full mt-1 text-sm outline-none border-b border-gray-200 py-1.5 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 block">Filter by Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="mt-1 text-sm outline-none border-b border-gray-200 py-1.5 bg-transparent cursor-pointer"
            >
              <option value="all">All Requests</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Request cards */}
      {loading ? (
        <p className="text-sm text-gray-500">Loading requests...</p>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <p className="text-sm text-gray-500">No requests match your search.</p>
        </div>
      ) : (
        filtered.map((r) => {
          const blockReason = getBlockReason(r)
          const isPending = r.status === 'pending'
          return (
            <div
              key={r._id}
              className={`rounded-xl border p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 ${cardTint(r)}`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-gray-800">{r.studentName}</h2>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${STATUS_STYLES[r.status]}`}>
                    {r.status}
                  </span>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 capitalize">
                    Project: {r.projectStatus}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">{r.email}</p>
                <p className="text-sm font-medium text-gray-800 mt-2">{r.projectTitle}</p>
                {r.message && (
                  <p className="text-xs text-gray-600 mt-1 italic">"{r.message}"</p>
                )}
                <p className="text-xs text-gray-400 mt-1">Submitted: {formatDate(r.createdAt)}</p>
                {isPending && blockReason && (
                  <p className="text-xs font-semibold text-gray-700 mt-2">{blockReason}</p>
                )}
              </div>

              {isPending && (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => setAccepting(r)}
                    disabled={!!blockReason}
                    title={blockReason || 'Accept this request'}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition
                      ${blockReason
                        ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                        : 'bg-emerald-500 hover:bg-emerald-600 text-white cursor-pointer'}`}
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => {
                      setRejectFeedback('')
                      setRejecting(r)
                    }}
                    className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          )
        })
      )}

      {/* Accept confirm */}
      {accepting && (
        <ConfirmDialog
          title="Accept request?"
          message={`You will become the supervisor of ${accepting.studentName} for "${accepting.projectTitle}".`}
          confirmLabel="Accept"
          loadingLabel="Accepting…"
          confirmColor="bg-emerald-500 hover:bg-emerald-600"
          loading={actionLoading}
          onConfirm={confirmAccept}
          onCancel={() => setAccepting(null)}
        />
      )}

      {/* Reject modal with optional feedback */}
      {rejecting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => !actionLoading && setRejecting(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-gray-800">Reject Supervision Request?</h3>
            <p className="text-xs text-gray-500 mt-1">
              Declining {rejecting.studentName}'s request will keep their proposal approved so they can request another supervisor.
            </p>

            <label className="block text-xs font-medium text-gray-700 mt-4 mb-1.5">
              Feedback for Student (optional)
            </label>
            <textarea
              rows={3}
              value={rejectFeedback}
              onChange={(e) => setRejectFeedback(e.target.value)}
              placeholder="Explain why you cannot supervise (e.g., max student capacity reached)..."
              className="w-full resize-none rounded-lg border border-gray-200 p-2.5 text-sm text-gray-700 focus:border-red-400 focus:outline-none"
            />

            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setRejecting(null)}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={confirmReject}
                className="px-4 py-2 text-sm font-medium text-white bg-red-500 hover:bg-red-600 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? 'Rejecting…' : 'Reject Request'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} />
    </div>
  )
}
import { useState, useEffect, useMemo } from 'react'
import { FaProjectDiagram, FaClock, FaCheckCircle, FaTimesCircle } from 'react-icons/fa'
import StatCard from '../../components/stat-card/StatCard'
import Toast from '../../components/toast/ToastMsg'
import ConfirmDialog from '../../components/confirm-dialogue/ConfirmDialogue'

const TOAST_DURATION = 3000
const STATUSES = ['pending', 'approved', 'rejected']

const STATUS_STYLES = {
  pending: 'bg-amber-50 text-amber-600',
  approved: 'bg-emerald-50 text-emerald-600',
  assigned: 'bg-emerald-50 text-emerald-600',
  completed: 'bg-blue-50 text-blue-600',
  rejected: 'bg-red-50 text-red-600',
}

const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

export default function AdminProjects() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [approving, setApproving] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [remarks, setRemarks] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [toast, setToast] = useState(null)

  const showToast = (msg, success = true) => {
    setToast({ msg, success })
    setTimeout(() => setToast(null), TOAST_DURATION)
  }

  const normalizeProject = (p) => ({
    ...p,
    studentName: p.studentId?.name || p.studentName || 'Unknown Student',
    supervisor: p.supervisorId?.name || p.supervisor || 'Not Assigned',
    remarks: p.remarks || '',
  })

  const fetchProjects = async () => {
    setLoading(true)
    try {
      const token = localStorage.getItem('token')
      const res = await fetch('http://localhost:5000/api/projects', {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await res.json()
      if (res.ok) {
        const list = Array.isArray(data) ? data : data.projects || []
        setProjects(list.map(normalizeProject))
      } else {
        showToast(data.message || 'Failed to load proposals', false)
      }
    } catch (err) {
      console.error('Fetch projects error:', err)
      showToast('Server connection error', false)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let isMounted = true

    const loadInitialProjects = async () => {
      try {
        const token = localStorage.getItem('token')
        const res = await fetch('http://localhost:5000/api/projects', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const data = await res.json()
        if (isMounted) {
          if (res.ok) {
            const list = Array.isArray(data) ? data : data.projects || []
            setProjects(list.map(normalizeProject))
          } else {
            showToast(data.message || 'Failed to load proposals', false)
          }
        }
      } catch (err) {
        console.error('Fetch projects error:', err)
        if (isMounted) showToast('Server connection error', false)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadInitialProjects()

    return () => {
      isMounted = false
    }
  }, [])

  // Count approved + assigned + completed as Approved proposals
  const approvedCount = useMemo(
    () => projects.filter((p) => ['approved', 'assigned', 'completed'].includes(p.status)).length,
    [projects]
  )
  const pendingCount = useMemo(
    () => projects.filter((p) => p.status === 'pending').length,
    [projects]
  )
  const rejectedCount = useMemo(
    () => projects.filter((p) => p.status === 'rejected').length,
    [projects]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return projects.filter((p) => {
      const matchesStatus =
        status === 'all' ||
        (status === 'approved'
          ? ['approved', 'assigned', 'completed'].includes(p.status)
          : p.status === status)
      const matchesQuery =
        !q ||
        p.title?.toLowerCase().includes(q) ||
        p.studentName?.toLowerCase().includes(q)
      return matchesStatus && matchesQuery
    })
  }, [projects, search, status])

  const confirmApprove = async () => {
    if (!approving) return
    setActionLoading(true)
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`http://localhost:5000/api/projects/${approving._id}/approve`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (res.ok) {
        showToast('Proposal approved and student notified', true)
        setApproving(null)
        fetchProjects()
      } else {
        showToast(data.message || 'Failed to approve proposal', false)
      }
    } catch (err) {
      console.error('Approve error:', err)
      showToast('Server error while approving', false)
    } finally {
      setActionLoading(false)
    }
  }

  const confirmReject = async () => {
    if (!remarks.trim()) {
      return showToast('Please enter feedback/reason for rejection', false)
    }
    setActionLoading(true)
    try {
      const token = localStorage.getItem('token')
      const res = await fetch(`http://localhost:5000/api/projects/${rejecting._id}/reject`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ remarks: remarks.trim() }),
      })
      const data = await res.json()
      if (res.ok) {
        showToast('Proposal rejected and feedback sent to student', true)
        closeReject()
        fetchProjects()
      } else {
        showToast(data.message || 'Failed to reject proposal', false)
      }
    } catch (err) {
      console.error('Reject error:', err)
      showToast('Server error while rejecting', false)
    } finally {
      setActionLoading(false)
    }
  }

  const closeReject = () => {
    setRejecting(null)
    setRemarks('')
  }

  return (
    <>
      {/* Header */}
      <div className="bg-white rounded-xl border border-gray-100 p-5">
        <h1 className="text-lg font-semibold text-gray-800">Projects</h1>
        <p className="text-sm text-gray-500">Review student project proposals and approve or reject them</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          icon={<FaProjectDiagram />}
          label="Total Projects"
          value={projects.length}
          color="bg-blue-50"
          iconColor="text-blue-500"
          bg="#e0f2fe"
        />
        <StatCard
          icon={<FaClock />}
          label="Pending"
          value={pendingCount}
          color="bg-amber-50"
          iconColor="text-amber-500"
          bg="#fef3c7"
        />
        <StatCard
          icon={<FaCheckCircle />}
          label="Approved"
          value={approvedCount}
          color="bg-emerald-50"
          iconColor="text-emerald-500"
          bg="#dcfce7"
        />
        <StatCard
          icon={<FaTimesCircle />}
          label="Rejected"
          value={rejectedCount}
          color="bg-red-50"
          iconColor="text-red-500"
          bg="#fee2e2"
        />
      </div>

      {/* Search + filter */}
      <div className="bg-white rounded-xl border border-gray-100 p-5 flex flex-col sm:flex-row gap-4 sm:items-end">
        <div className="flex-1">
          <label className="text-sm font-medium text-gray-700">Search Projects</label>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project title or student name..."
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
            <option value="all">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-100">
        {loading ? (
          <p className="p-5 text-sm text-gray-500">Loading projects...</p>
        ) : filtered.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">No student proposals found.</p>
        ) : (
          filtered.map((p) => (
            <div key={p._id} className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-semibold text-gray-800">{p.title}</h2>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${
                      STATUS_STYLES[p.status] || 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
                <p className="text-sm text-gray-500 mt-1">{p.description}</p>
                <p className="text-xs text-gray-400 mt-2">
                  {p.studentName} · Supervisor: {p.supervisor} · Submitted {formatDate(p.createdAt)}
                </p>
                {p.status === 'rejected' && p.remarks && (
                  <p className="text-xs text-red-500 mt-1 font-medium">Reason: {p.remarks}</p>
                )}
              </div>

              {p.status === 'pending' && (
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => setApproving(p)}
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => setRejecting(p)}
                    className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Approve confirm */}
      {approving && (
        <ConfirmDialog
          title="Approve project?"
          message={`"${approving.title}" will be marked as approved and the student will be notified.`}
          confirmLabel="Approve"
          loadingLabel="Approving…"
          confirmColor="bg-emerald-500 hover:bg-emerald-600"
          loading={actionLoading}
          onConfirm={confirmApprove}
          onCancel={() => setApproving(null)}
        />
      )}

      {/* Reject modal (needs a reason) */}
      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-base font-semibold text-gray-800">Reject project</h2>
            <p className="text-sm text-gray-500 mt-1">
              Tell the student why &ldquo;{rejecting.title}&rdquo; was rejected so they can improve it.
            </p>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={4}
              placeholder="Reason for rejection..."
              className="w-full mt-4 text-sm outline-none border border-gray-200 rounded-lg p-3 focus:border-blue-500 resize-none"
            />
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={closeReject}
                className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmReject}
                disabled={actionLoading}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition cursor-pointer disabled:opacity-60"
              >
                {actionLoading ? 'Rejecting…' : 'Reject project'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} />
    </>
  )
}
import { useEffect, useState } from 'react'
import { FaCheckCircle, FaClock, FaTimesCircle } from 'react-icons/fa'
import api from '../../api/axios'
import BaseCard from '../../components/base-card/BaseCard'
import ChatWidget from '../../components/chat-widget/ChatWidget'

const inputClass =
  'w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-700 ' +
  'placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-400 transition'

export default function SubmitProposal() {
  const [proposals, setProposals] = useState([])
  const [fetching, setFetching] = useState(true)

  const [form, setForm] = useState({ title: '', description: '' })
  const [errors, setErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const fetchProposalHistory = async () => {
    try {
      setFetching(true)
      const { data } = await api.get('/projects/my-history')
      setProposals(Array.isArray(data) ? data : [])
    } catch {
      setProposals([])
    } finally {
      setFetching(false)
    }
  }

  useEffect(() => {
    let ignore = false

    const loadInitialHistory = async () => {
      try {
        const { data } = await api.get('/projects/my-history')
        if (!ignore) {
          setProposals(Array.isArray(data) ? data : [])
        }
      } catch {
        if (!ignore) setProposals([])
      } finally {
        if (!ignore) setFetching(false)
      }
    }

    loadInitialHistory()
    return () => {
      ignore = true
    }
  }, [])

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: '' }))
    setApiError('')
    setSuccess(false)
  }

  const validate = () => {
    const next = {}
    if (!form.title.trim()) next.title = 'Project title is required.'
    if (!form.description.trim()) next.description = 'Project description is required.'
    else if (form.description.trim().length < 30) next.description = 'Please write at least 30 characters.'
    return next
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const found = validate()
    if (Object.keys(found).length) return setErrors(found)

    setLoading(true)
    setApiError('')
    setSuccess(false)
    try {
      await api.post('/projects', {
        title: form.title.trim(),
        description: form.description.trim(),
      })
      setSuccess(true)
      setForm({ title: '', description: '' })
      await fetchProposalHistory()
    } catch (err) {
      setApiError(err.response?.data?.message || 'Failed to submit proposal.')
    } finally {
      setLoading(false)
    }
  }

  if (fetching) {
    return <p className="text-sm text-slate-500">Loading proposal status...</p>
  }

  
  // Active proposal = any non-rejected proposal (pending, approved, assigned, or completed)
  const activeProposal = proposals.find(
    (p) => p.status?.toLowerCase() !== 'rejected'
  )

  // All rejected proposals remain in this history list permanently
  const rejectedProposals = proposals.filter(
    (p) => p.status?.toLowerCase() === 'rejected'
  )

  const activeStatus = activeProposal?.status?.toLowerCase()

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Active Proposal Card (Shown when student has a Pending or Approved proposal) */}
      {activeProposal && (
        <BaseCard title="Your Current Proposal">
          <div className="flex flex-wrap items-center justify-between gap-3 -mt-3 mb-4 pb-4 border-b border-slate-100">
            <p className="text-xs text-slate-500">
              {activeStatus === 'pending'
                ? 'Your proposal is awaiting Admin review. You cannot submit another proposal while it is pending.'
                : `Your proposal is currently ${activeStatus}. Further proposal submissions are disabled.`}
            </p>

            {activeStatus === 'pending' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                <FaClock /> Pending
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                <FaCheckCircle /> {activeStatus}
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-[11px] text-slate-400 font-medium">Project Title</p>
              <p className="text-sm text-slate-700 font-semibold">{activeProposal.title}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-medium">Project Description</p>
              <p className="text-sm text-slate-600">{activeProposal.description}</p>
            </div>
          </div>
        </BaseCard>
      )}

      {/* 2. Proposal Submission Form (Shown ONLY when no Pending or Approved proposal exists) */}
      {!activeProposal && (
        <BaseCard title={rejectedProposals.length > 0 ? 'Submit New Proposal' : 'Submit Proposal'}>
          <p className="text-xs text-slate-500 -mt-3 mb-4 pb-4 border-b border-slate-100">
            Please fill out all sections of your project proposal. Make sure to be detailed and clear about your project goals.
          </p>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div>
              <label htmlFor="title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Project Title
              </label>
              <input
                id="title"
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="Enter your project title"
                className={inputClass}
              />
              {errors.title && <p className="text-xs text-red-500 mt-1">{errors.title}</p>}
            </div>

            <div>
              <label htmlFor="description" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Project Description
              </label>
              <textarea
                id="description"
                name="description"
                rows={5}
                value={form.description}
                onChange={handleChange}
                placeholder="Provide a detailed description of your project..."
                className={`${inputClass} resize-y`}
              />
              {errors.description && <p className="text-xs text-red-500 mt-1">{errors.description}</p>}
            </div>

            <div className="flex items-center justify-end gap-4 pt-4 border-t border-slate-100">
              {apiError && <p className="text-xs text-red-600">{apiError}</p>}
              {success && <p className="text-xs text-green-600">Proposal submitted successfully.</p>}
              <button
                type="submit"
                disabled={loading}
                className="bg-indigo-500 hover:bg-indigo-600 disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition cursor-pointer"
              >
                {loading ? 'Submitting...' : 'Submit Proposal'}
              </button>
            </div>
          </form>
        </BaseCard>
      )}

      {/* 3. All Rejected Proposals History (Always visible, cannot be deleted by student) */}
      {rejectedProposals.length > 0 && (
        <BaseCard title={`Rejected Proposals History (${rejectedProposals.length})`}>
          <p className="text-xs text-slate-500 -mt-3 mb-4 pb-4 border-b border-slate-100">
            Previously rejected proposals remain recorded below for reference.
          </p>

          <div className="space-y-4">
            {rejectedProposals.map((item) => (
              <div
                key={item._id}
                className="rounded-xl border border-rose-100 bg-rose-50/30 p-4 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-800">{item.title}</h4>
                  <div className="flex items-center gap-2">
                    {item.createdAt && (
                      <span className="text-[11px] text-slate-400">
                        Submitted: {new Date(item.createdAt).toLocaleDateString()}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                      <FaTimesCircle /> Rejected
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </BaseCard>
      )}
      <ChatWidget />
    </div>
  )
}                                     
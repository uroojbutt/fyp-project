import { useState } from 'react'
import api from '../../api/axios'

export default function SupervisorRecommendation({ projectId, canRequest, onRequest }) {
    const [results, setResults] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const handleRecommend = async () => {
        setLoading(true)
        setError('')
        try {
            const res = await api.post(`/ai/recommendations/${projectId}`)
            setResults(res.data.recommendations)
        } catch (err) {
            setError(err.response?.data?.message || 'Could not get recommendations.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="mb-5">
            <button
                type="button"
                onClick={handleRecommend}
                disabled={loading}
                className="inline-flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2 rounded-lg cursor-pointer"
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    aria-hidden="true"
                    className={`h-5 w-5 ${loading ? 'animate-pulse' : ''}`}
                >
                    <path d="M10 4H8a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4v-2" />
                    <path
                        fill="currentColor"
                        stroke="none"
                        d="M17 1c.6 3.6 2.4 5.4 6 6-3.6.6-5.4 2.4-6 6-.6-3.6-2.4-5.4-6-6 3.6-.6 5.4-2.4 6-6z"
                    />
                    <path
                        fill="currentColor"
                        stroke="none"
                        d="M9.5 10.5c.35 2.1 1.4 3.15 3.5 3.5-2.1.35-3.15 1.4-3.5 3.5-.35-2.1-1.4-3.15-3.5-3.5 2.1-.35 3.15-1.4 3.5-3.5z"
                    />
                </svg>
                {loading ? 'Analyzing proposal...' : 'Recommend Supervisor'}
            </button>

            {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
            {results?.length === 0 && <p className="mt-3 text-xs text-slate-500">No matching supervisor found.</p>}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                {results?.slice(0, 3).map((r) => (
                    <div key={r.id} className="border border-indigo-200 bg-indigo-50/40 rounded-xl p-4">
                        <div className="flex justify-between gap-2">
                            <h4 className="text-sm font-semibold text-slate-700">{r.name}</h4>
                            <span className="text-xs font-semibold text-indigo-600">{r.match}% match</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{r.expertise}{r.dept ? ` • ${r.dept}` : ''}</p>
                        <p className="text-xs text-slate-500 mb-3">Slots left: {r.slotsLeft}</p>
                        <button
                            type="button"
                            onClick={() => onRequest({ _id: r.id, name: r.name, dept: r.dept })}
                            disabled={!canRequest || r.slotsLeft === 0}
                            className="w-full bg-indigo-500 text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {r.slotsLeft === 0 ? 'Slots Full' : 'Request Supervisor'}
                        </button>
                    </div>
                ))}
            </div>
        </div>
    )
}
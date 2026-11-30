import { useState, useEffect, useMemo } from 'react'
import { FaTimes, FaFileAlt, FaDownload } from 'react-icons/fa'

const FILES_URL = 'http://localhost:5000/api/files?studentOnly=true'

const getToken = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}')?.token || localStorage.getItem('token') || ''
  } catch {
    return ''
  }
}

export default function ViewReport({ onClose }) {
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    const load = async () => {
      try {
        const token = getToken()
        const res = await fetch(FILES_URL, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.message || 'Failed to fetch files')

        const rawList = Array.isArray(data) ? data : data.files || []
        const normalized = rawList.map((f) => ({
          _id: f._id || f.id,
          fileName: f.filename || f.fileName || 'Untitled File',
          projectTitle: f.projectId?.title || f.projectTitle || 'No Project Linked',
          studentName: f.uploadedBy?.name || f.studentName || 'Unknown Student',
          category: f.category || 'Submissions',
          uploadedAt: f.createdAt ? new Date(f.createdAt).toLocaleDateString() : '',
        }))

        setFiles(normalized)
      } catch (err) {
        console.error('ViewReport load error:', err)
        setError('Could not load student files.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return files
    return files.filter((f) =>
      [f.fileName, f.projectTitle, f.studentName].some((v) => v?.toLowerCase().includes(q))
    )
  }, [files, search])

  const handleDownload = async (file) => {
    try {
      const token = getToken()
      const res = await fetch(`http://localhost:5000/api/files/download/${file._id}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error('Download failed')
      const blob = await res.blob()
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href
      a.download = file.fileName || 'file'
      a.click()
      URL.revokeObjectURL(href)
    } catch (err) {
      console.error('Download error:', err)
      alert('Failed to download file.')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-xl shadow-xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Student Uploaded Reports & Files</h2>
            <p className="text-xs text-gray-500">All files submitted by students across projects</p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition cursor-pointer"
          >
            <FaTimes size={16} />
          </button>
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by file name, student name, or project title..."
          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm outline-none
                     focus:border-blue-500 transition mb-4"
        />

        <div className="overflow-y-auto flex flex-col gap-3">
          {loading && <p className="text-sm text-gray-400 text-center py-6">Loading files…</p>}
          {error && <p className="text-sm text-red-500 text-center py-6">{error}</p>}
          {!loading && !error && filtered.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-6">No student files found.</p>
          )}
          {filtered.map((f) => (
            <div
              key={f._id}
              className="flex items-center justify-between gap-3 bg-gray-50 border border-gray-100 rounded-xl px-4 py-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                  <FaFileAlt size={15} />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-gray-800 truncate">{f.fileName}</div>
                  <div className="text-xs text-gray-600 truncate mt-0.5">
                    <span className="font-medium">Project:</span> {f.projectTitle}
                  </div>
                  <div className="text-xs text-gray-500 truncate">
                    <span className="font-medium">Student:</span> {f.studentName}
                    {f.uploadedAt ? ` • ${f.uploadedAt}` : ''}
                  </div>
                </div>
              </div>
              <button
                onClick={() => handleDownload(f)}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 border border-blue-500 text-blue-600 rounded-lg
                           text-xs font-medium hover:bg-blue-50 transition cursor-pointer"
              >
                <FaDownload size={11} /> Download
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
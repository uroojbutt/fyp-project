import { useEffect, useRef, useState } from 'react'
import {
  FaFileAlt,
  FaArchive,
  FaFileCode,
  FaFileUpload,
  FaDownload,
  FaExclamationTriangle,
  FaBook,
} from 'react-icons/fa'

import api from '../../api/axios'
import BaseCard from '../../components/base-card/BaseCard'
import EmptyState from '../../components/empty-state/EmptyState'
import ChatWidget from '../../components/chat-widget/ChatWidget'

const MAX_SIZE_MB = 50

const uploadTypes = [
  { key: 'Report', title: 'Report', hint: 'PDF, DOC, DOCX', accept: '.pdf,.doc,.docx', icon: <FaFileAlt /> },
  { key: 'Presentation', title: 'Presentation', hint: 'PPT, PPTX, PDF', accept: '.ppt,.pptx,.pdf', icon: <FaArchive /> },
  { key: 'Code Files', title: 'Code Files', hint: 'ZIP, RAR, TAR', accept: '.zip,.rar,.tar', icon: <FaFileCode /> },
]

function UploadBox({ type, file, onSelect, disabled }) {
  const inputRef = useRef(null)

  return (
    <div
      className={`flex flex-col items-center text-center border-2 border-dashed rounded-xl px-4 py-6 transition ${
        disabled ? 'border-slate-200 bg-slate-50/60 opacity-60' : 'border-slate-200'
      }`}
    >
      <span className="text-4xl text-slate-400 mb-2">{type.icon}</span>
      <h4 className="text-sm font-semibold text-slate-700">{type.title}</h4>
      <p className="text-xs text-slate-500 mt-1 mb-3">
        Upload your {type.title.toLowerCase()} ({type.hint})
      </p>

      <input
        ref={inputRef}
        type="file"
        accept={type.accept}
        disabled={disabled}
        className="hidden"
        onChange={(e) => {
          onSelect(type.key, e.target.files[0])
          e.target.value = ''
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current.click()}
        className="text-sm font-semibold text-indigo-500 border border-indigo-500 rounded-lg px-4 py-1.5 hover:bg-indigo-50 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
      >
        Choose File
      </button>

      {file && <p className="text-xs text-green-600 mt-3 truncate max-w-full font-medium">{file.name}</p>}
    </div>
  )
}

export default function UploadFiles() {
  const [project, setProject] = useState(null)
  const [deadlinesClosed, setDeadlinesClosed] = useState(false)
  const [resources, setResources] = useState([])
  const [fetching, setFetching] = useState(true)

  const [selected, setSelected] = useState({ Report: null, Presentation: null, 'Code Files': null })
  const [uploaded, setUploaded] = useState([])
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [downloadingId, setDownloadingId] = useState(null)

  useEffect(() => {
    let ignore = false

    const initPage = async () => {
      try {
        const [projRes, dlRes, allFilesRes] = await Promise.allSettled([
          api.get('/projects/my'),
          api.get('/admin/deadlines'),
          api.get('/files'),
        ])

        const proj =
          projRes.status === 'fulfilled'
            ? projRes.value.data?.project || projRes.value.data
            : null
        if (!ignore) setProject(proj || null)

        if (dlRes.status === 'fulfilled') {
          const allDl = Array.isArray(dlRes.value.data) ? dlRes.value.data : []
          const hasOpen = allDl.some((d) => d.status === 'upcoming' || d.status === 'overdue')
          if (!ignore) setDeadlinesClosed(allDl.length > 0 && !hasOpen)
        }

        if (allFilesRes.status === 'fulfilled') {
          const allFiles = Array.isArray(allFilesRes.value.data) ? allFilesRes.value.data : []
          const adminResources = allFiles.filter((f) =>
            ['Guidelines', 'Templates'].includes(f.category)
          )
          if (!ignore) setResources(adminResources)
        }

        if (proj?._id) {
          const filesRes = await api.get(`/files/project/${proj._id}`)
          if (!ignore) {
            setUploaded(Array.isArray(filesRes.data) ? filesRes.data : [])
          }
        }
      } catch {
        if (!ignore) {
          setProject(null)
          setUploaded([])
        }
      } finally {
        if (!ignore) setFetching(false)
      }
    }

    initPage()
    return () => {
      ignore = true
    }
  }, [])

  const refreshProjectFiles = async (projectId) => {
    if (!projectId) return
    try {
      const filesRes = await api.get(`/files/project/${projectId}`)
      setUploaded(Array.isArray(filesRes.data) ? filesRes.data : [])
    } catch {
      // Keep current list on transient error
    }
  }

  const status = project?.status?.toLowerCase()
  const isUploadBlocked = !project || status === 'rejected' || deadlinesClosed

  const handleSelect = (key, file) => {
    if (!file || isUploadBlocked) return
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      return setError(`${file.name} is larger than ${MAX_SIZE_MB} MB.`)
    }
    setError('')
    setSuccess('')
    setSelected((prev) => ({ ...prev, [key]: file }))
  }

  const hasSelection = Object.values(selected).some(Boolean)

  const handleUpload = async () => {
    if (isUploadBlocked || !hasSelection) return

    setLoading(true)
    setError('')
    setSuccess('')

    try {
      const entries = Object.entries(selected).filter(([, file]) => Boolean(file))

      for (const [docType, file] of entries) {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('category', 'Submissions')
        formData.append('description', docType)
        formData.append('projectId', project._id)

        await api.post('/files/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      }

      setSelected({ Report: null, Presentation: null, 'Code Files': null })
      setSuccess(
        entries.length > 1
          ? `${entries.length} files uploaded successfully.`
          : 'File uploaded successfully.'
      )
      await refreshProjectFiles(project._id)
    } catch (err) {
      setError(err.response?.data?.message || 'File upload failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = async (file) => {
    try {
      setDownloadingId(file._id)
      const response = await api.get(`/files/download/${file._id}`, {
        responseType: 'blob',
      })

      const url = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', file.filename || file.name || 'download')
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to download file.')
    } finally {
      setDownloadingId(null)
    }
  }

  const formatFileSize = (bytes) => {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  if (fetching) {
    return <p className="text-sm text-slate-500">Loading project files...</p>
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Dedicated Card: Admin Templates & Guidelines */}
      <BaseCard title="Templates & Guidelines">
        <p className="text-xs text-slate-500 -mt-3 mb-4 pb-4 border-b border-slate-100">
          Official templates (Scope, SRS, SDS, Report), FYP guidelines, and semester calendar uploaded by Admin.
        </p>

        {resources.length === 0 ? (
          <EmptyState icon={<FaBook />} message="No templates or guidelines uploaded yet" />
        ) : (
          <div className="divide-y divide-slate-100">
            {resources.map((resFile) => (
              <div
                key={resFile._id}
                className="flex flex-wrap justify-between items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-700 truncate">
                    {resFile.filename}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        resFile.category === 'Guidelines'
                          ? 'bg-purple-50 text-purple-600'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {resFile.category}
                    </span>
                    {resFile.description && <span>{resFile.description}</span>}
                    {resFile.size && <span>• {formatFileSize(resFile.size)}</span>}
                    {resFile.createdAt && (
                      <span>• {new Date(resFile.createdAt).toLocaleDateString()}</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownload(resFile)}
                  disabled={downloadingId === resFile._id}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 disabled:opacity-50 px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  <FaDownload />
                  {downloadingId === resFile._id ? 'Downloading...' : 'Download'}
                </button>
              </div>
            ))}
          </div>
        )}
      </BaseCard>

      {/* Student Submission Upload Card */}
      <BaseCard title="Upload Project Files">
        <p className="text-xs text-slate-500 -mt-3 mb-4 pb-4 border-b border-slate-100">
          Upload your project documents including reports, presentations, and code files.
        </p>

        {!project && (
          <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 mb-4 text-xs text-amber-800">
            <FaExclamationTriangle className="shrink-0 text-amber-500" />
            <span>You must submit a project proposal before uploading files.</span>
          </div>
        )}

        {status === 'rejected' && (
          <div className="flex items-center gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 mb-4 text-xs text-rose-700 font-medium">
            <FaExclamationTriangle className="shrink-0 text-rose-500" />
            <span>
              File upload is disabled because your project proposal ({project.title}) was rejected. Please submit a new proposal first.
            </span>
          </div>
        )}

        {deadlinesClosed && status !== 'rejected' && (
          <div className="flex items-center gap-2.5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 mb-4 text-xs text-amber-800 font-medium">
            <FaExclamationTriangle className="shrink-0 text-amber-500" />
            <span>Submission window closed: All deadlines have been marked completed by Admin.</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {uploadTypes.map((t) => (
            <UploadBox
              key={t.key}
              type={t}
              file={selected[t.key]}
              onSelect={handleSelect}
              disabled={isUploadBlocked}
            />
          ))}
        </div>

        {error && <p className="text-xs text-red-500 mt-3">{error}</p>}
        {success && <p className="text-xs text-green-600 mt-3">{success}</p>}

        <div className="flex justify-end mt-4">
          <button
            type="button"
            onClick={handleUpload}
            disabled={isUploadBlocked || !hasSelection || loading}
            className="bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition cursor-pointer"
          >
            {loading ? 'Uploading...' : 'Upload Selected Files'}
          </button>
        </div>
        <ChatWidget />
      </BaseCard>

      {/* Student's Own Uploaded Submissions */}
      <BaseCard title="Uploaded Files">
        <p className="text-xs text-slate-500 -mt-3 mb-4 pb-4 border-b border-slate-100">
          Manage your uploaded project files
        </p>

        {uploaded.length === 0 ? (
          <EmptyState icon={<FaFileUpload />} message="No files uploaded yet" />
        ) : (
          <div className="divide-y divide-slate-100">
            {uploaded.map((f) => (
              <div key={f._id} className="flex flex-wrap justify-between items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-700 truncate">
                    {f.filename || f.name}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                    {(f.description || f.category) && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-600 font-medium">
                        {f.description || f.category}
                      </span>
                    )}
                    {f.type && <span>{f.type}</span>}
                    {f.size && <span>• {formatFileSize(f.size)}</span>}
                    {f.createdAt && <span>• {new Date(f.createdAt).toLocaleDateString()}</span>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownload(f)}
                  disabled={downloadingId === f._id}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 disabled:opacity-50 px-3 py-1.5 rounded-lg transition cursor-pointer"
                >
                  <FaDownload />
                  {downloadingId === f._id ? 'Downloading...' : 'Download'}
                </button>
              </div>
            ))}
          </div>
        )}
      </BaseCard>
    </div>
  )
}
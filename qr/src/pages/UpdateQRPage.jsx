import { useMemo, useRef, useState } from 'react'
import QRCode from 'qrcode'
import './UpdateQRPage.css'
import { API_ENDPOINTS } from '../config/api'

function UpdateQRPage({ user, onBack }) {
    // 0: Details, 1: Generate, 2: Send/Download
    const [step, setStep] = useState(0)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const [reason, setReason] = useState('')
    const [confirmEmail, setConfirmEmail] = useState('')

    // ✅ Student details entered by mess worker (do not prefill from user)
    const [studentName, setStudentName] = useState('')
    const [studentEmail, setStudentEmail] = useState('')
    const [rollNumber, setRollNumber] = useState('')
    const [hostel, setHostel] = useState('')

    const [newQR, setNewQR] = useState(null) // dataURL
    const [newHashedQR, setNewHashedQR] = useState(null)
    const [newUniqueId, setNewUniqueId] = useState(null)

    const canvasRef = useRef(null)

    const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:3001'

    const safeJson = async (res) => {
        const text = await res.text()
        try {
            return { ok: res.ok, status: res.status, data: JSON.parse(text) }
        } catch {
            return { ok: res.ok, status: res.status, data: null, raw: text }
        }
    }

    const normalizedConfirmMatches = useMemo(() => {
        return confirmEmail.trim().toLowerCase() === studentEmail.trim().toLowerCase()
    }, [confirmEmail, studentEmail])

    const canContinue =
        studentName.trim().length >= 2 &&
        studentEmail.trim().includes('@') &&
        rollNumber.trim().length >= 2 &&
        hostel.trim().length >= 2 &&
        !!reason &&
        normalizedConfirmMatches

    const handleContinue = () => {
        setError('')
        setSuccess('')

        if (!studentName.trim()) return setError('Enter student name.')
        if (!studentEmail.trim()) return setError('Enter student email.')
        if (!rollNumber.trim()) return setError('Enter roll number.')
        if (!hostel.trim()) return setError('Enter hostel.')
        if (!reason) return setError('Please select a reason for update.')
        if (!normalizedConfirmMatches) return setError('Email confirmation does not match.')

        setStep(1)
    }

    const generateNewQR = async () => {
        setLoading(true)
        setError('')
        setSuccess('')

        try {
            const response = await fetch(API_ENDPOINTS.GENERATE_QR, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    studentEmail: studentEmail.trim(),
                    reason,
                    // optional: can be used later if you add "find by roll+hostel" logic in Apps Script
                    studentName: studentName.trim(),
                    rollNumber: rollNumber.trim(),
                    hostel: hostel.trim(),
                }),
            })

            const parsed = await safeJson(response)

            if (!parsed.ok) {
                const msg = parsed.data?.message || parsed.raw || `Generate failed (${parsed.status})`
                setError(msg)
                return
            }

            if (!parsed.data?.success) {
                setError(parsed.data?.message || 'Failed to generate QR.')
                return
            }

            const uid = parsed.data.uniqueId
            const hash = parsed.data.hashedQRCode

            if (!uid) {
                setError('Server returned no uniqueId.')
                return
            }

            const qrPayload = JSON.stringify({ id: uid })
            const qrImage = await QRCode.toDataURL(qrPayload, {
                errorCorrectionLevel: 'H',
                type: 'image/png',
                quality: 0.95,
                margin: 1,
                width: 320,
            })

            setNewUniqueId(uid)
            setNewHashedQR(hash || null)
            setNewQR(qrImage)
            setSuccess('✅ New QR generated. Now you can email it to the student.')
            setStep(2)
        } catch (err) {
            console.error('generateNewQR error:', err)
            setError(`Cannot reach server at ${API_BASE}. Start backend and try again.`)
        } finally {
            setLoading(false)
        }
    }

    const sendEmailQR = async () => {
        if (!newQR) return

        setLoading(true)
        setError('')
        setSuccess('')

        try {
            const response = await fetch(API_ENDPOINTS.SEND_UPDATED_QR, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    studentEmail: studentEmail.trim(),
                    studentName: studentName.trim(),
                    qrImage: newQR,
                    hashedQRCode: newHashedQR,
                    reason,
                    rollNumber: rollNumber.trim(),
                    hostel: hostel.trim(),
                    newUniqueId,
                }),
            })

            const parsed = await safeJson(response)

            if (!parsed.ok) {
                const msg = parsed.data?.message || parsed.raw || `Email failed (${parsed.status})`
                setError(msg)
                return
            }

            if (!parsed.data?.success) {
                setError(parsed.data?.message || 'Failed to send updated QR email.')
                return
            }

            setSuccess('✅ Updated QR sent to student email!')
        } catch (err) {
            console.error('sendEmailQR error:', err)
            setError(`Cannot reach server at ${API_BASE}. Start backend and try again.`)
        } finally {
            setLoading(false)
        }
    }

    const downloadQR = () => {
        if (!newQR) return
        const a = document.createElement('a')
        a.href = newQR
        a.download = `updated-qr-${rollNumber.trim() || 'student'}.png`
        document.body.appendChild(a)
        a.click()
        a.remove()
    }

    const reset = () => {
        setStep(0)
        setLoading(false)
        setError('')
        setSuccess('')
        setNewQR(null)
        setNewHashedQR(null)
        setNewUniqueId(null)
        setReason('')
        setConfirmEmail('')

        setStudentName('')
        setStudentEmail('')
        setRollNumber('')
        setHostel('')
    }

    return (
        <div className="update-qr-wrapper">
            <div className="update-qr-header">
                <button className="back-btn" onClick={onBack}>← Back</button>
                <h2>Update Student QR</h2>
                <div className="step-indicator">Step {step + 1}/3</div>
            </div>

            {error && (
                <div className="update-qr-error">
                    <strong>Error:</strong> {error}
                </div>
            )}

            {success && (
                <div className="update-qr-success">
                    {success}
                </div>
            )}

            {/* STEP 0: Ask student details (mess worker enters) */}
            {step === 0 && (
                <div className="update-qr-card">
                    <h3>Enter Student Details</h3>

                    <div className="update-qr-form">
                        <label>Student Name</label>
                        <input
                            value={studentName}
                            onChange={(e) => setStudentName(e.target.value)}
                            autoComplete="off"
                        />

                        <label>Student Email</label>
                        <input
                            type="email"
                            value={studentEmail}
                            onChange={(e) => setStudentEmail(e.target.value)}
                            placeholder="e.g., student@iitd.ac.in"
                            autoComplete="off"
                        />

                        <label>Roll Number</label>
                        <input
                            value={rollNumber}
                            onChange={(e) => setRollNumber(e.target.value)}
                            placeholder="e.g., 2023MT1xxxx"
                            autoComplete="off"
                        />

                        <label>Hostel</label>
                        <input
                            value={hostel}
                            onChange={(e) => setHostel(e.target.value)}
                            placeholder="e.g., Udaigiri"
                            autoComplete="off"
                        />

                        <label>Reason for Update</label>
                        <select value={reason} onChange={(e) => setReason(e.target.value)}>
                            <option value="">Select reason</option>
                            <option value="Lost phone">Lost phone</option>
                            <option value="QR compromised">QR compromised</option>
                            <option value="New device">New device</option>
                            <option value="Other">Other</option>
                        </select>

                        <label>Confirm Student Email (type again)</label>
                        <input
                            type="email"
                            value={confirmEmail}
                            onChange={(e) => setConfirmEmail(e.target.value)}
                            placeholder="Re-enter the same email"
                            autoComplete="off"
                        />
                    </div>

                    <div className="update-qr-actions">
                        <button className="secondary-btn" onClick={reset} disabled={loading}>
                            Clear
                        </button>
                        <button className="primary-btn" onClick={handleContinue} disabled={!canContinue || loading}>
                            Continue
                        </button>
                    </div>
                </div>
            )}

            {/* STEP 1: Generate */}
            {step === 1 && (
                <div className="update-qr-card">
                    <h3>Generate New QR</h3>
                    <p style={{ color: 'rgba(255,255,255,0.7)', marginTop: 0 }}>
                        Student: <strong>{studentName}</strong> ({studentEmail})
                    </p>

                    <div className="update-qr-actions">
                        <button className="secondary-btn" onClick={() => setStep(0)} disabled={loading}>
                            Back
                        </button>
                        <button className="primary-btn" onClick={generateNewQR} disabled={loading}>
                            {loading ? 'Generating...' : 'Generate QR'}
                        </button>
                    </div>
                </div>
            )}

            {/* STEP 2: Preview + Email/Download */}
            {step === 2 && (
                <div className="update-qr-card">
                    <h3>Preview & Send</h3>

                    <div className="detail-row">
                        <span className="detail-label">Student</span>
                        <span className="detail-value">{studentName}</span>
                    </div>
                    <div className="detail-row">
                        <span className="detail-label">Email</span>
                        <span className="detail-value">{studentEmail}</span>
                    </div>

                    <div className="detail-row">
                        <span className="detail-label">New Unique ID</span>
                        <span className="detail-value" style={{ wordBreak: 'break-all' }}>
                            {newUniqueId || '-'}
                        </span>
                    </div>

                    {newHashedQR && (
                        <div className="detail-row">
                            <span className="detail-label">Hash</span>
                            <span className="detail-value" style={{ wordBreak: 'break-all' }}>
                                {newHashedQR}
                            </span>
                        </div>
                    )}

                    {newQR && (
                        <div style={{ textAlign: 'center', marginTop: 16 }}>
                            <img src={newQR} alt="New QR" style={{ width: 240, height: 240, borderRadius: 12 }} />
                            <canvas ref={canvasRef} style={{ display: 'none' }} />
                        </div>
                    )}

                    <div className="update-qr-actions">
                        <button className="secondary-btn" onClick={() => setStep(1)} disabled={loading}>
                            Back
                        </button>
                        <button className="secondary-btn" onClick={downloadQR} disabled={!newQR || loading}>
                            Download
                        </button>
                        <button className="primary-btn" onClick={sendEmailQR} disabled={!newQR || loading}>
                            {loading ? 'Sending...' : 'Send Email'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default UpdateQRPage
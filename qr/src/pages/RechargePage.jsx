import { useState, useEffect } from 'react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import './RechargePage.css'
import { API_ENDPOINTS } from '../config/api'

function RechargePage({ onBack }) {
    const [scanResult, setScanResult] = useState(null)
    const [student, setStudent] = useState(null)
    const [loading, setLoading] = useState(false)
    const [recharging, setRecharging] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [rechargeAmount, setRechargeAmount] = useState(500)

    let scanner = null

    useEffect(() => {
        initScanner()
        return () => stopCamera()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const initScanner = () => {
        if (!document.getElementById('recharge-qr-reader')) return

        scanner = new Html5QrcodeScanner('recharge-qr-reader', {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0,
        })

        scanner.render(
            (decodedText) => {
                stopCamera()
                setScanResult(decodedText)
                fetchStudent(decodedText)
            },
            (err) => {
                // Ignore scanning errors as they fire continuously until a code is found
            }
        )
    }

    const stopCamera = () => {
        if (scanner) {
            scanner.clear().catch(console.error)
            scanner = null
        }
    }

    const fetchStudent = async (qrText) => {
        setLoading(true)
        setError('')
        setStudent(null)

        try {
            let uniqueId
            try {
                const parsed = JSON.parse(qrText)
                uniqueId = parsed.id || parsed.uniqueId || qrText
            } catch (e) {
                uniqueId = qrText
            }

            const response = await fetch(API_ENDPOINTS.GET_STUDENT || 'http://localhost:3001/api/get-student', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ uniqueId }),
            })

            const data = await response.json()

            if (data.success && data.student) {
                setStudent(data.student)
            } else {
                setError(data.message || 'Student not found.')
            }
        } catch (err) {
            setError('Invalid QR code format or server error.')
        } finally {
            setLoading(false)
        }
    }

    const handleRecharge = async () => {
        if (!student || !student.email) {
            setError('No student data available.')
            return
        }

        setRecharging(true)
        setError('')
        setSuccess('')

        try {
            const response = await fetch(API_ENDPOINTS.RECHARGE || 'http://localhost:3001/api/recharge', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    studentEmail: student.email,
                    amount: rechargeAmount,
                }),
            })

            const data = await response.json()

            if (data.success || data.success === undefined) {
                setSuccess(`✅ ₹${rechargeAmount} added! New balance: ₹${data.newBalance || (parseInt(student.balance) + rechargeAmount)}`)
                setStudent({
                    ...student,
                    balance: data.newBalance !== undefined ? data.newBalance : (parseInt(student.balance) + rechargeAmount),
                    status: 'Active',
                })

                // Auto-restart scanner after 3 seconds
                setTimeout(() => handleScanAgain(), 3000)
            } else {
                setError(data.message || 'Recharge failed.')
            }
        } catch (err) {
            setError('Server error: ' + err.message)
        } finally {
            setRecharging(false)
        }
    }

    const handleScanAgain = () => {
        stopCamera()
        setScanResult(null)
        setStudent(null)
        setError('')
        setSuccess('')

        setTimeout(() => {
            initScanner()
        }, 200)
    }

    const handleBack = () => {
        stopCamera()
        onBack()
    }

    return (
        <div className="app-container">
            <div className="recharge-wrapper">
                <div className="recharge-topbar">
                    <button className="back-btn" onClick={handleBack}>← Back</button>
                    <h2>💰 Recharge Balance</h2>
                </div>

                {!scanResult && (
                    <div className="scanner-section">
                        <div className="scanner-header">
                            <div className="scanner-icon">📷</div>
                            <h3>Scan Student QR Code</h3>
                            <p>Point the camera at the student's QR code to recharge</p>
                        </div>
                        <div id="recharge-qr-reader" className="qr-reader"></div>
                    </div>
                )}

                {loading && (
                    <div className="recharge-loading">
                        <div className="spinner"></div>
                        <p>Fetching student details...</p>
                    </div>
                )}

                {error && (
                    <div className="recharge-error">
                        <span>⚠️</span>
                        <span>{error}</span>
                        <button onClick={handleScanAgain} className="scan-again-btn" style={{ marginLeft: 10 }}>
                            🔄 Scan Again
                        </button>
                    </div>
                )}

                {success && (
                    <div className="recharge-success">
                        <span>✅</span>
                        <span>{success}</span>
                    </div>
                )}

                {student && (
                    <div className="student-card">
                        <div className="student-card-header">
                            <div className="student-avatar">👤</div>
                            <div>
                                <h3>{student.name || student.studentName}</h3>
                                <p>{student.email || student.studentEmail}</p>
                            </div>
                        </div>

                        <div className="student-details">
                            <div className="detail-row">
                                <span className="detail-label">Roll Number</span>
                                <span className="detail-value">{student.roll || student.rollNumber}</span>
                            </div>
                            <div className="detail-row">
                                <span className="detail-label">Hostel</span>
                                <span className="detail-value">{student.hostel}</span>
                            </div>
                            <div className="detail-row">
                                <span className="detail-label">Current Balance</span>
                                <span className={`detail-value balance ${student.balance < 100 ? 'low' : ''}`}>
                                    ₹{student.balance}
                                </span>
                            </div>
                            <div className="detail-row">
                                <span className="detail-label">Status</span>
                                <span className={`detail-value status ${(student.status || 'Active').toLowerCase() === 'active' ? 'active' : 'unupdated'}`}>
                                    {student.status || 'Active'}
                                </span>
                            </div>
                        </div>

                        <div className="recharge-amount">
                            <label htmlFor="recharge-amount">Recharge Amount (₹)</label>
                            <select
                                id="recharge-amount"
                                value={rechargeAmount}
                                onChange={(e) => setRechargeAmount(Number(e.target.value))}
                                className="amount-select"
                            >
                                <option value={500}>₹500</option>
                                <option value={1000}>₹1000</option>
                                <option value={1500}>₹1500</option>
                                <option value={2000}>₹2000</option>
                            </select>
                        </div>

                        <div className="recharge-actions">
                            <button
                                className="recharge-btn"
                                onClick={handleRecharge}
                                disabled={recharging}
                            >
                                {recharging ? '⏳ Processing...' : `💰 Recharge ₹${rechargeAmount}`}
                            </button>
                            <button className="scan-again-btn" onClick={handleScanAgain}>
                                🔄 Scan Another
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}

export default RechargePage
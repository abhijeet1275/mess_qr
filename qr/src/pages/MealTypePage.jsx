import { useState } from 'react'
import './MealTypePage.css'
import { generateStudentQR } from '../utils/qrUtils'
import { API_ENDPOINTS } from '../config/api'

function MealTypePage({ user, onSelect, onLogout, onRecharge, onUpdateQR }) {
    const [hoveredCard, setHoveredCard] = useState(null)
    const [showRegister, setShowRegister] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [regSuccess, setRegSuccess] = useState(false)
    const [generatedQR, setGeneratedQR] = useState(null)

    const [regName, setRegName] = useState('')
    const [regEmail, setRegEmail] = useState('')
    const [regRoll, setRegRoll] = useState('')
    const [regHostel, setRegHostel] = useState('')

    const [regMiscAmount, setRegMiscAmount] = useState('')

    const resetForm = () => {
        setRegName('')
        setRegEmail('')
        setRegRoll('')
        setRegHostel('')
        setRegMiscAmount('')
    }

    const handleRegister = async (e) => {
        e.preventDefault()
        setError('')
        setRegSuccess(false)

        if (!regName || !regEmail || !regRoll || !regHostel) {
            setError('Please fill all fields.')
            return
        }

        const isDayScholar = String(regHostel || '').trim().toLowerCase() === 'day scholar'

        let miscAmount = 0
        if (isDayScholar) {
            if (regMiscAmount === '' || regMiscAmount == null) {
                setError('Please enter miscellaneous amount for Day Scholar.')
                return
            }
            miscAmount = Number(regMiscAmount)
            if (!Number.isFinite(miscAmount) || miscAmount < 0) {
                setError('Miscellaneous amount must be a valid non-negative number.')
                return
            }
        }

        setLoading(true)
        try {
            const studentData = {
                name: regName,
                email: regEmail,
                roll: regRoll,
                hostel: regHostel,
            }

            const { qrDataUrl, uniqueId } = await generateStudentQR(studentData)
            setGeneratedQR(qrDataUrl)

            const registerRes = await fetch(API_ENDPOINTS.SEND_QR_EMAIL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    studentName: regName,
                    studentEmail: regEmail,
                    rollNumber: regRoll,
                    hostel: regHostel,
                    qrImage: qrDataUrl,
                    uniqueId,
                    startingBalance: 500,
                }),
            })

            const registerData = await registerRes.json()
            if (!registerRes.ok || !registerData.success) {
                throw new Error(registerData.message || 'Registration failed')
            }

            if (isDayScholar && miscAmount > 0) {
                const deductRes = await fetch(API_ENDPOINTS.RECHARGE, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        studentEmail: regEmail,
                        amount: -miscAmount,
                    }),
                })

                const deductData = await deductRes.json()
                if (!deductRes.ok || !deductData.success) {
                    throw new Error(deductData.message || 'Registration done, but misc deduction failed')
                }
            }

            setRegSuccess(true)
            setError('')
            setTimeout(() => {
                setRegSuccess(false)
                setGeneratedQR(null)
                setShowRegister(false)
                resetForm()
            }, 4000)
        } catch (err) {
            console.error(err)
            setError(err.message || 'Something went wrong')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="app-container">
            <div className="meal-type-wrapper">
                <div className="meal-type-topbar">
                    <button className="back-btn" onClick={onLogout}>← Logout</button>
                    <div className="topbar-actions">
                        <button className="recharge-toggle-btn" onClick={(e) => { e.stopPropagation(); onRecharge(); }}>
                            💰 Recharge Balance
                        </button>
                        <button
                            className={`register-toggle-btn ${showRegister ? 'active' : ''}`}
                            onClick={(e) => { e.stopPropagation(); setShowRegister(!showRegister); setError(''); setGeneratedQR(null) }}
                        >
                            {showRegister ? '✕ Close' : '📝 Register Student'}
                        </button>
                        <button
                            className={`register-toggle-btn ${showRegister ? 'active' : ''}`}
                            onClick={() => onUpdateQR && onUpdateQR()}
                            title="Update your QR code"
                        >
                            🔄 Update QR
                        </button>
                    </div>
                </div>

                {showRegister && (
                    <div className="register-panel">
                        <div className="register-panel-header">
                            <h2>📝 Register a New Student</h2>
                            <p>Fill in student details to generate QR and email it</p>
                        </div>

                        {error && (
                            <div className="error-message">
                                <span>⚠️</span>
                                <span>{error}</span>
                            </div>
                        )}

                        {regSuccess && (
                            <div className="success-message">
                                <span>✅</span>
                                <span>Student registered! QR code sent to {regEmail}</span>
                            </div>
                        )}

                        {generatedQR && (
                            <div className="qr-preview">
                                <img src={generatedQR} alt="Generated QR Code" />
                                <p>QR Code generated for {regName}</p>
                            </div>
                        )}

                        <form onSubmit={handleRegister}>
                            <div className="form-row">
                                <div className="form-group">
                                    <label>Student Name</label>
                                    <div className="input-wrapper">
                                        <span className="input-icon">👤</span>
                                        <input type="text" placeholder="Full name" value={regName} onChange={(e) => setRegName(e.target.value)} />
                                    </div>
                                </div>
                                <div className="form-group">
                                    <label>Student Email</label>
                                    <div className="input-wrapper">
                                        <span className="input-icon">📧</span>
                                        <input type="email" placeholder="kerberos_id@iitd.ac.in" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} />
                                    </div>
                                </div>
                            </div>

                            <div className="form-row">
                                <div className="form-group">
                                    <label>Roll Number</label>
                                    <div className="input-wrapper">
                                        <span className="input-icon">🎫</span>
                                        <input type="text" placeholder="2024CS10001" value={regRoll} onChange={(e) => setRegRoll(e.target.value)} />
                                    </div>
                                </div>
                                <div className="form-group">
                                    <label>Hostel</label>
                                    <div className="input-wrapper">
                                        <span className="input-icon">🏠</span>
                                        <input type="text" placeholder="Hostel name (type: Day Scholar for day scholars)" value={regHostel} onChange={(e) => setRegHostel(e.target.value)} />
                                    </div>
                                </div>
                            </div>

                            {String(regHostel || '').trim().toLowerCase() === 'day scholar' && (
                                <div className="form-row">
                                    <div className="form-group" style={{ flex: 1 }}>
                                        <label>Miscellaneous Amount (₹) to Deduct</label>
                                        <div className="input-wrapper">
                                            <span className="input-icon">🧾</span>
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                placeholder="e.g., 20"
                                                value={regMiscAmount}
                                                onChange={(e) => setRegMiscAmount(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            <button type="submit" className="login-btn register-btn" disabled={loading}>
                                {loading ? '⏳ Generating QR & Sending Email...' : '📝 Register & Send QR'}
                            </button>
                        </form>
                    </div>
                )}

                {!showRegister && (
                    <>
                        <div className="meal-type-header">
                            <div className="meal-type-logo">🍽️</div>
                            <h1>Welcome!</h1>
                            <p>Choose your meal category to continue</p>
                        </div>

                        <div className="meal-type-cards">
                            <div
                                className={`meal-type-card extra-messing ${hoveredCard === 'extra' ? 'hovered' : ''}`}
                                onMouseEnter={() => setHoveredCard('extra')}
                                onMouseLeave={() => setHoveredCard(null)}
                                onClick={() => onSelect('extra-messing')}
                            >
                                <div className="meal-card-icon">🏠</div>
                                <h2>Extra Messing</h2>
                                <p>For hostel residents availing extra messing</p>
                                <div className="meal-card-features">

                                    <span>✓ QR based entry</span>
                                </div>
                                <div className="meal-card-arrow">→</div>
                            </div>

                            <div
                                className={`meal-type-card day-scholar ${hoveredCard === 'day' ? 'hovered' : ''}`}
                                onMouseEnter={() => setHoveredCard('day')}
                                onMouseLeave={() => setHoveredCard(null)}
                                onClick={() => onSelect('day-scholar')}
                            >
                                <div className="meal-card-icon">🎓</div>
                                <h2>Day Scholar</h2>
                                <p>For day scholars who want to avail mess facilities on campus</p>
                                <div className="meal-card-features">
                                    <span>✓ Flexible plans</span>
                                    <span>✓ QR based entry</span>
                                </div>
                                <div className="meal-card-arrow">→</div>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}

export default MealTypePage
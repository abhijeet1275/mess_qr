import { useState, useEffect, useRef, useCallback } from 'react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import { useOrderQueue } from '../context/OrderQueueContext'
import './ExtraMessingPage.css'

function ExtraMessingPage({ onBack }) {
    const [scanResult, setScanResult] = useState(null)
    const [student, setStudent] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')
    const [processing, setProcessing] = useState(false)
    const [showMiscInput, setShowMiscInput] = useState(false)
    const [miscPrice, setMiscPrice] = useState('')

    // Get global queue context
    const { orderQueue, addToQueue } = useOrderQueue()

    const scannerRef = useRef(null)
    const isInitialized = useRef(false)

    const meals = [
        { id: 1, name: 'Paneer Bhurji', price: 24, emoji: '🧀' },
        { id: 2, name: 'Egg Bhurji', price: 22, emoji: '🥚' },
        { id: 3, name: 'Fried Rice', price: 10, emoji: '🍚' },
        { id: 4, name: 'Egg Fried Rice', price: 21, emoji: '🍚' },
        { id: 5, name: 'Paneer Fried Rice', price: 25, emoji: '🧀' },
    ]

    const stopCamera = useCallback(() => {
        if (scannerRef.current) {
            try {
                scannerRef.current.clear()
            } catch (e) { }
            scannerRef.current = null
        }

        document.querySelectorAll('video').forEach(video => {
            if (video.srcObject) {
                video.srcObject.getTracks().forEach(track => track.stop())
                video.srcObject = null
            }
        })

        const readerEl = document.getElementById('extra-messing-qr-reader')
        if (readerEl) {
            readerEl.innerHTML = ''
        }

        isInitialized.current = false
    }, [])

    const initScanner = useCallback(() => {
        if (isInitialized.current) return
        isInitialized.current = true

        const readerEl = document.getElementById('extra-messing-qr-reader')
        if (!readerEl) return

        readerEl.innerHTML = ''

        const scanner = new Html5QrcodeScanner('extra-messing-qr-reader', {
            qrbox: { width: 280, height: 280 },
            fps: 10,
            rememberLastUsedCamera: true,
        })

        scanner.render(
            (decodedText) => {
                scanner.clear().catch(() => { })
                scannerRef.current = null
                isInitialized.current = false
                setScanResult(decodedText)
                fetchStudent(decodedText)
            },
            () => { }
        )

        scannerRef.current = scanner
    }, [])

    useEffect(() => {
        stopCamera()

        const timeout = setTimeout(() => {
            initScanner()
        }, 200)

        return () => {
            clearTimeout(timeout)
            stopCamera()
        }
    }, [initScanner, stopCamera])

    const fetchStudent = async (qrText) => {
        setLoading(true)
        setError('')
        setStudent(null)

        try {
            const parsed = JSON.parse(qrText)
            const uniqueId = parsed.id

            const response = await fetch('http://localhost:3001/api/get-student', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ uniqueId }),
            })

            const data = await response.json()

            if (data.success) {
                setStudent(data.student)
            } else {
                setError(data.message || 'Student not found.')
            }
        } catch (err) {
            console.error(err)
            setError('Invalid QR code format.')
        } finally {
            setLoading(false)
        }
    }

    const handleMealSelect = async (meal) => {
        if (!student) return

        if (student.balance < meal.price) {
            setError(`Insufficient balance! Need ₹${meal.price}, Available: ₹${student.balance}. Please recharge.`)
            return
        }

        setProcessing(true)
        setError('')
        setSuccess('')

        try {
            const response = await fetch('http://localhost:3001/api/verify-student', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uniqueId: student.uniqueId,
                    mealCost: meal.price,
                }),
            })

            const data = await response.json()

            if (data.valid) {
                // Add to global queue
                addToQueue({
                    name: student.name,
                    roll: student.roll,
                    items: [meal.name],
                })

                setSuccess(`✅ ${meal.name} ordered! ₹${meal.price} deducted. Remaining balance: ₹${data.student.balance}`)
                setStudent(data.student)
                setTimeout(() => {
                    handleScanAgain()
                }, 3000)
            } else {
                setError(data.message || 'Transaction failed.')
            }
        } catch (err) {
            console.error(err)
            setError('Server error. Is the server running?')
        } finally {
            setProcessing(false)
        }
    }

    const handleMiscellaneous = async () => {
        if (!student) return
        if (!miscPrice || isNaN(miscPrice) || miscPrice <= 0) {
            setError('Please enter a valid price.')
            return
        }

        const price = parseFloat(miscPrice)

        if (student.balance < price) {
            setError(`Insufficient balance! Need ₹${price}, Available: ₹${student.balance}. Please recharge.`)
            return
        }

        setProcessing(true)
        setError('')
        setSuccess('')

        try {
            const response = await fetch('http://localhost:3001/api/verify-student', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uniqueId: student.uniqueId,
                    mealCost: price,
                }),
            })

            const data = await response.json()

            if (data.valid) {
                // Add to global queue
                addToQueue({
                    name: student.name,
                    roll: student.roll,
                    items: [`Miscellaneous (₹${price})`],
                })

                setSuccess(`✅ Order placed! ₹${price} deducted. Remaining balance: ₹${data.student.balance}`)
                setStudent(data.student)
                setMiscPrice('')
                setShowMiscInput(false)
                setTimeout(() => {
                    handleScanAgain()
                }, 3000)
            } else {
                setError(data.message || 'Transaction failed.')
            }
        } catch (err) {
            console.error(err)
            setError('Server error. Is the server running?')
        } finally {
            setProcessing(false)
        }
    }

    const handleScanAgain = () => {
        stopCamera()
        setScanResult(null)
        setStudent(null)
        setError('')
        setSuccess('')
        setShowMiscInput(false)
        setMiscPrice('')

        setTimeout(() => {
            initScanner()
        }, 200)
    }

    const handleBack = () => {
        stopCamera()
        onBack()
    }

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60)
        const secs = seconds % 60
        return `${mins}:${secs.toString().padStart(2, '0')}`
    }

    return (
        <div className="app-container">
            <div className="extra-messing-wrapper">
                <div className="extra-messing-topbar">
                    <button className="back-btn" onClick={handleBack}>← Back</button>
                    <h2>🏠 Extra Messing</h2>
                    <div className="queue-badge">
                        📋 Queue: {orderQueue.length}
                    </div>
                </div>

                <div className="main-content-with-queue">
                    {/* Left Side - Scanner & Meals */}
                    <div className="main-content">
                        {/* Scanner Section */}
                        {!scanResult && (
                            <div className="scanner-section">
                                <div className="scanner-header">
                                    <div className="scanner-icon">📷</div>
                                    <h3>Scan Your QR Code</h3>
                                    <p>Point the camera at your QR code to order meal</p>
                                </div>
                                <div id="extra-messing-qr-reader" className="qr-reader"></div>
                            </div>
                        )}

                        {/* Loading */}
                        {loading && (
                            <div className="loading-section">
                                <div className="spinner"></div>
                                <p>Fetching your details...</p>
                            </div>
                        )}

                        {/* Error */}
                        {error && (
                            <div className="error-message">
                                <span>⚠️</span>
                                <span>{error}</span>
                                <button onClick={handleScanAgain} className="scan-again-btn">
                                    🔄 Scan Again
                                </button>
                            </div>
                        )}

                        {/* Success */}
                        {success && (
                            <div className="success-message">
                                <span>✅</span>
                                <span>{success}</span>
                            </div>
                        )}

                        {/* Student Info & Meal Selection */}
                        {student && !error && !success && (
                            <div className="student-meal-section">
                                <div className="student-info-card">
                                    <div className="student-info-header">
                                        <div className="student-avatar">👤</div>
                                        <div>
                                            <h3>{student.name}</h3>
                                            <p>{student.roll}</p>
                                        </div>
                                    </div>

                                    <div className="balance-display">
                                        <span>Current Balance</span>
                                        <span className={`balance-amount ${student.balance < 50 ? 'low' : ''}`}>
                                            ₹{student.balance}
                                        </span>
                                    </div>
                                </div>

                                <div className="meals-section">
                                    <h4>Select Your Meal</h4>
                                    <div className="meals-grid">
                                        {meals.map((meal) => (
                                            <button
                                                key={meal.id}
                                                className={`meal-card ${student.balance < meal.price ? 'insufficient' : ''}`}
                                                onClick={() => handleMealSelect(meal)}
                                                disabled={processing || student.balance < meal.price}
                                                title={student.balance < meal.price ? 'Insufficient balance' : ''}
                                            >
                                                <div className="meal-emoji">{meal.emoji}</div>
                                                <div className="meal-name">{meal.name}</div>
                                                <div className="meal-price">₹{meal.price}</div>
                                                {student.balance < meal.price && (
                                                    <div className="insufficient-badge">❌ Low Balance</div>
                                                )}
                                            </button>
                                        ))}

                                        {/* Miscellaneous Option */}
                                        <button
                                            className="meal-card miscellaneous"
                                            onClick={() => setShowMiscInput(!showMiscInput)}
                                            disabled={processing}
                                        >
                                            <div className="meal-emoji">🛒</div>
                                            <div className="meal-name">Miscellaneous</div>
                                            <div className="meal-price">Custom</div>
                                        </button>
                                    </div>

                                    {/* Miscellaneous Price Input */}
                                    {showMiscInput && (
                                        <div className="misc-input-section">
                                            <div className="misc-input-group">
                                                <label>Enter Price (₹)</label>
                                                <div className="input-wrapper">
                                                    <span className="input-icon">₹</span>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        max="500"
                                                        placeholder="Enter amount"
                                                        value={miscPrice}
                                                        onChange={(e) => setMiscPrice(e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                            <button
                                                className="confirm-misc-btn"
                                                onClick={handleMiscellaneous}
                                                disabled={processing || !miscPrice}
                                            >
                                                {processing ? '⏳ Processing...' : '✅ Confirm Purchase'}
                                            </button>
                                        </div>
                                    )}
                                </div>

                                <button
                                    className="scan-again-btn-large"
                                    onClick={handleScanAgain}
                                    disabled={processing}
                                >
                                    🔄 Scan Another Student
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Right Side - Order Queue */}
                    <div className="order-queue-section">
                        <div className="queue-header">
                            <h3>📋 Order Queue</h3>
                            <span className="queue-count">{orderQueue.length}</span>
                        </div>

                        <div className="queue-list">
                            {orderQueue.length === 0 ? (
                                <div className="queue-empty">
                                    <div className="empty-icon">📭</div>
                                    <p>No pending orders</p>
                                </div>
                            ) : (
                                orderQueue.map((order, index) => (
                                    <div key={order.id} className="queue-item">
                                        <div className="queue-item-header">
                                            <div className="queue-number">#{index + 1}</div>
                                            <div className="queue-timer" style={{
                                                color: order.timeRemaining <= 30 ? '#ff6b6b' : '#69f0ae'
                                            }}>
                                                ⏱ {formatTime(order.timeRemaining)}
                                            </div>
                                        </div>
                                        <div className="queue-item-info">
                                            <p className="queue-student-name">👤 {order.name}</p>
                                            <p className="queue-student-roll">{order.roll}</p>
                                        </div>
                                        <div className="queue-items">
                                            {order.items.map((item, idx) => (
                                                <span key={idx} className="queue-item-tag">
                                                    {item}
                                                </span>
                                            ))}
                                        </div>
                                        <div className="queue-time">
                                            {order.timestamp.toLocaleTimeString('en-IN')}
                                        </div>
                                        <div className={`queue-progress-bar ${order.timeRemaining <= 30 ? 'warning' : ''}`}>
                                            <div
                                                className="progress-fill"
                                                style={{ width: `${(order.timeRemaining / 120) * 100}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}

export default ExtraMessingPage
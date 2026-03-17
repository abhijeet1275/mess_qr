import { useState, useEffect, useRef, useCallback } from 'react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import { API_ENDPOINTS } from '../config/api'

function ScannerPage({ user, mealType, onBack }) {
    const [scanResult, setScanResult] = useState(null)
    const [verifyResult, setVerifyResult] = useState(null)
    const [loading, setLoading] = useState(false)
    const [miscAmount, setMiscAmount] = useState('')
    const scannerRef = useRef(null)
    const isInitialized = useRef(false)

    const mealPrices = {
        'extra-messing': 50,
        'day-scholar': 60,
    }

    const stopCamera = useCallback(() => {
        if (scannerRef.current) {
            try { scannerRef.current.clear() } catch (e) { }
            scannerRef.current = null
        }

        document.querySelectorAll('video').forEach(video => {
            if (video.srcObject) {
                video.srcObject.getTracks().forEach(track => track.stop())
                video.srcObject = null
            }
        })

        const readerEl = document.getElementById('qr-reader')
        if (readerEl) readerEl.innerHTML = ''

        isInitialized.current = false
    }, [])

    const verifyMeal = async (decodedText) => {
        setLoading(true)
        setVerifyResult(null)

        try {
            let uniqueId = ''
            try {
                const parsed = JSON.parse(decodedText)
                uniqueId = parsed?.id || ''
            } catch {
                uniqueId = decodedText
            }

            uniqueId = String(uniqueId || '').trim()
            if (!uniqueId) {
                setVerifyResult({ valid: false, message: 'Invalid QR: unique id not found' })
                return
            }

            const baseCost = mealPrices[mealType] || 50
            let totalCost = baseCost
            if (mealType === 'day-scholar') {
                const misc = miscAmount === '' ? 0 : Number(miscAmount)
                if (!Number.isFinite(misc) || misc < 0) {
                    setVerifyResult({ valid: false, message: 'Misc amount must be a valid non-negative number.' })
                    return
                }
                totalCost = misc
            }

            // ✅ Use API_ENDPOINTS
            const response = await fetch(API_ENDPOINTS.VERIFY_STUDENT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    uniqueId,
                    mealCost: totalCost,
                    mealType,
                    miscAmount: mealType === 'day-scholar' ? totalCost : 0,
                }),
            })

            const data = await response.json()
            setVerifyResult(data)
        } catch (err) {
            console.error(err)
            setVerifyResult({ valid: false, message: err.message || 'Verification failed' })
        } finally {
            setLoading(false)
        }
    }

    const initScanner = useCallback(() => {
        if (isInitialized.current) return
        isInitialized.current = true

        const readerEl = document.getElementById('qr-reader')
        if (!readerEl) return

        readerEl.innerHTML = ''

        const scanner = new Html5QrcodeScanner('qr-reader', {
            qrbox: { width: 280, height: 280 },
            fps: 10,
            rememberLastUsedCamera: true,
            showTorchButtonIfSupported: true,
        })

        scanner.render(
            (decodedText) => {
                scanner.clear().catch(() => { })
                scannerRef.current = null
                isInitialized.current = false

                setScanResult(decodedText)

                // ✅ Auto-verify only for extra-messing
                if (mealType !== 'day-scholar') {
                    verifyMeal(decodedText)
                }
                // For day-scholar: wait for misc + confirm click
            },
            () => { }
        )

        scannerRef.current = scanner
    }, [mealType, verifyMeal])

    useEffect(() => {
        stopCamera()
        const timeout = setTimeout(() => { initScanner() }, 200)

        return () => {
            clearTimeout(timeout)
            stopCamera()
        }
    }, [initScanner, stopCamera])

    const handleScanAgain = () => {
        stopCamera()
        setScanResult(null)
        setVerifyResult(null)
        setLoading(false)
        setMiscAmount('')
        setTimeout(() => { initScanner() }, 200)
    }

    const handleBack = () => {
        stopCamera()
        onBack()
    }

    const baseCost = mealPrices[mealType] || 50
    const extraMiscPreview =
        mealType === 'day-scholar' ? (miscAmount === '' ? 0 : Number(miscAmount)) : 0

    // ✅ Day Scholar preview should be misc only (not 60 + misc)
    const totalPreview =
        mealType === 'day-scholar'
            ? (Number.isFinite(extraMiscPreview) && extraMiscPreview > 0 ? extraMiscPreview : 0)
            : baseCost

    return (
        <div className="app-container">
            <div className="scanner-wrapper" style={{ maxWidth: 600, margin: '0 auto', padding: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
                    <button className="back-btn" onClick={handleBack}>← Back</button>
                    <h2 style={{ color: '#fff', margin: 0 }}>
                        🍽️ {mealType === 'extra-messing' ? 'Extra Messing' : 'Day Scholar'} Scanner
                    </h2>
                </div>

                {/* ✅ Day Scholar: after scan, ask misc + confirm */}
                {mealType === 'day-scholar' && scanResult && !verifyResult && (
                    <div style={{
                        background: 'rgba(255,255,255,0.06)',
                        borderRadius: 16,
                        padding: 16,
                        border: '1px solid rgba(255,255,255,0.1)',
                        marginBottom: 16
                    }}>
                        <label style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, fontWeight: 600 }}>
                            Miscellaneous Amount (₹) to Deduct (optional)
                        </label>

                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={miscAmount}
                            onChange={(e) => setMiscAmount(e.target.value)}
                            placeholder="e.g., 20"
                            style={{
                                width: '100%',
                                marginTop: 8,
                                padding: '10px 12px',
                                borderRadius: 10,
                                border: '1px solid rgba(255,255,255,0.18)',
                                background: 'rgba(0,0,0,0.25)',
                                color: '#fff',
                                outline: 'none',
                            }}
                        />

                        <div style={{ marginTop: 8, color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
                            Total deduction now = ₹{totalPreview}
                        </div>

                        <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                            <button
                                onClick={handleScanAgain}
                                disabled={loading}
                                style={{
                                    padding: '10px 14px',
                                    background: 'rgba(255,255,255,0.08)',
                                    color: '#fff',
                                    border: '1px solid rgba(255,255,255,0.12)',
                                    borderRadius: 10,
                                    cursor: 'pointer',
                                }}
                            >
                                Rescan
                            </button>

                            <button
                                onClick={() => verifyMeal(scanResult)}
                                disabled={loading}
                                style={{
                                    flex: 1,
                                    padding: '10px 14px',
                                    background: 'linear-gradient(135deg, #7c5cfc, #5a3de8)',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: 10,
                                    cursor: 'pointer',
                                    fontWeight: 700,
                                }}
                            >
                                {loading ? 'Verifying...' : `Confirm Deduction ₹${totalPreview}`}
                            </button>
                        </div>
                    </div>
                )}

                {/* Scanner box: show only when not yet scanned and not verified */}
                {!scanResult && !verifyResult && (
                    <div style={{
                        background: 'rgba(255,255,255,0.06)',
                        borderRadius: 16,
                        padding: 24,
                        border: '1px solid rgba(255,255,255,0.1)'
                    }}>
                        <div style={{ textAlign: 'center', marginBottom: 16 }}>
                            <div style={{ fontSize: 40 }}>📷</div>
                            <h3 style={{ color: '#fff' }}>Scan Student QR</h3>

                        </div>
                        <div id="qr-reader"></div>
                    </div>
                )}

                {loading && (
                    <div style={{ textAlign: 'center', padding: 40 }}>
                        <p style={{ color: 'rgba(255,255,255,0.6)' }}>⏳ Verifying...</p>
                    </div>
                )}

                {verifyResult && (
                    <div style={{
                        background: verifyResult.valid
                            ? 'rgba(76,175,80,0.15)'
                            : 'rgba(244,67,54,0.15)',
                        border: `1px solid ${verifyResult.valid ? 'rgba(76,175,80,0.3)' : 'rgba(244,67,54,0.3)'}`,
                        borderRadius: 16,
                        padding: 24,
                        textAlign: 'center',
                    }}>
                        <div style={{ fontSize: 48, marginBottom: 12 }}>
                            {verifyResult.valid ? '✅' : '❌'}
                        </div>
                        <h3 style={{ color: verifyResult.valid ? '#69f0ae' : '#ff6b6b' }}>
                            {verifyResult.valid ? 'Meal Verified!' : 'Verification Failed'}
                        </h3>
                        <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14 }}>
                            {verifyResult.message}
                        </p>
                        {verifyResult.student && (
                            <div style={{
                                background: 'rgba(255,255,255,0.06)',
                                borderRadius: 12,
                                padding: 16,
                                marginTop: 16,
                                textAlign: 'left'
                            }}>
                                <p style={{ color: '#fff', margin: '6px 0' }}>👤 {verifyResult.student.name}</p>
                                <p style={{ color: 'rgba(255,255,255,0.6)', margin: '6px 0' }}>🎫 {verifyResult.student.roll}</p>
                                <p style={{ color: 'rgba(255,255,255,0.6)', margin: '6px 0' }}>💰 Balance: ₹{verifyResult.student.balance}</p>
                            </div>
                        )}
                        <button
                            onClick={handleScanAgain}
                            style={{
                                marginTop: 20,
                                padding: '12px 24px',
                                background: 'linear-gradient(135deg, #7c5cfc, #5a3de8)',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 12,
                                fontSize: 14,
                                cursor: 'pointer',
                            }}
                        >
                            🔄 Scan Next Student
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}

export default ScannerPage
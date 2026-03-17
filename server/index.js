require('dotenv').config()

const express = require('express')
const cors = require('cors')
const nodemailer = require('nodemailer')
const crypto = require('crypto')

const app = express()
app.use(cors())
app.use(express.json({ limit: '10mb' }))

// ✅ This is your Apps Script Web App URL (not "Google Sheets API" in the traditional sense)
const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL

const GMAIL_USER = process.env.GMAIL_USER
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD

const DEFAULT_STARTING_BALANCE = Number(process.env.DEFAULT_STARTING_BALANCE || 500)
const PORT = Number(process.env.PORT || 3001)

if (!APPS_SCRIPT_URL) throw new Error('Missing env var: APPS_SCRIPT_URL')
if (!GMAIL_USER) throw new Error('Missing env var: GMAIL_USER')
if (!GMAIL_APP_PASSWORD) throw new Error('Missing env var: GMAIL_APP_PASSWORD')

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD,
    },
})

transporter.verify((error, success) => {
    if (error) {
        console.error('❌ Gmail connection FAILED:', error.message)
    } else {
        console.log('✅ Gmail connected successfully')
    }
})

function sha256Hex(input) {
    return crypto.createHash('sha256').update(String(input), 'utf8').digest('hex')
}

function newUniqueIdFor(email) {
    // stable prefix + randomness
    return `${String(email).trim().toLowerCase()}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`
}

function stripQuotes(v) {
    const s = String(v ?? '').trim()
    return s.replace(/^['"]|['"]$/g, '').trim()
}

app.get('/', (req, res) => {
    res.json({ status: 'Mess QR Server is running ✅' })
})

app.post('/api/login', (req, res) => {
    const { id, password } = req.body || {}

    const allowedId = stripQuotes(process.env.WORKER_ID)
    const allowedPassword = stripQuotes(process.env.WORKER_PASSWORD)

    if (!allowedId || !allowedPassword) {
        return res.status(500).json({ success: false, message: 'Server login is not configured' })
    }

    const incomingId = String(id || '').trim()
    const incomingPassword = String(password || '')

    if (incomingId !== allowedId || incomingPassword !== allowedPassword) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' })
    }

    return res.json({
        success: true,
        user: { name: 'Worker', id: incomingId },
    })
})

app.post('/api/send-qr-email', async (req, res) => {
    const {
        studentName,
        studentEmail,
        rollNumber,
        hostel,
        qrImage,
        uniqueId,
        startingBalance,
    } = req.body

    if (!studentName || !studentEmail || !rollNumber || !hostel || !qrImage || !uniqueId) {
        return res.status(400).json({ success: false, message: 'Missing required fields' })
    }

    try {
        // ✅ Standard payload used everywhere (register + update + scan)
        const qrPayload = JSON.stringify({ id: uniqueId })
        const hashedQRCode = sha256Hex(qrPayload)

        const sheetRes = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            redirect: 'follow',
            body: JSON.stringify({
                action: 'register',
                uniqueId,
                studentName,
                studentEmail,
                rollNumber,
                hostel,
                amount: Number.isFinite(Number(startingBalance))
                    ? Number(startingBalance)
                    : DEFAULT_STARTING_BALANCE,
                hashedQRCode,
                qrPayload,
            }),
        })

        const contentType = sheetRes.headers.get('content-type')
        let sheetData

        if (contentType && contentType.includes('application/json')) {
            sheetData = await sheetRes.json()
        } else {
            const textResponse = await sheetRes.text()
            try {
                sheetData = JSON.parse(textResponse)
            } catch {
                return res.status(500).json({
                    success: false,
                    message: 'Google Sheet API returned invalid response.',
                })
            }
        }

        console.log('📊 Sheet response:', sheetData)

        if (!sheetData.success) {
            return res.status(400).json({ success: false, message: sheetData.message })
        }

        console.log('📧 Sending email to', studentEmail, '...')

        const base64Data = qrImage.replace(/^data:image\/png;base64,/, '')

        await transporter.sendMail({
            from: `"Mess QR System" <${GMAIL_USER}>`,
            to: studentEmail,
            subject: '🍽️ Your Mess QR Code - Registration Successful',
            html: `
                <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f8f9fa; border-radius: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(135deg, #7c5cfc, #5a3de8); padding: 32px; text-align: center;">
                        <h1 style="color: #fff; margin: 0; font-size: 28px;">🍽️ Mess QR</h1>
                        <p style="color: rgba(255,255,255,0.8); margin-top: 8px;">Registration Successful!</p>
                    </div>
                    <div style="padding: 32px;">
                        <h2 style="color: #1a1a2e; margin-bottom: 20px;">Welcome, ${studentName}!</h2>
                        <div style="background: #fff; border-radius: 12px; padding: 20px; margin-bottom: 24px; border: 1px solid #e0e0e0;">
                            <table style="width: 100%; border-collapse: collapse;">
                                <tr><td style="padding: 10px 0; color: #888;">Name</td><td style="padding: 10px 0; color: #1a1a2e; font-weight: 600; text-align: right;">${studentName}</td></tr>
                                <tr><td style="padding: 10px 0; color: #888;">Roll Number</td><td style="padding: 10px 0; color: #1a1a2e; font-weight: 600; text-align: right;">${rollNumber}</td></tr>
                                <tr><td style="padding: 10px 0; color: #888;">Hostel</td><td style="padding: 10px 0; color: #1a1a2e; font-weight: 600; text-align: right;">${hostel}</td></tr>
                                <tr><td style="padding: 10px 0; color: #888;">Balance</td><td style="padding: 10px 0; color: #43a047; font-weight: 700; text-align: right; font-size: 18px;">₹${Number.isFinite(Number(startingBalance)) ? Number(startingBalance) : DEFAULT_STARTING_BALANCE}</td></tr>
                            </table>
                        </div>

                        <div style="text-align: center; margin: 28px 0;">
                            <p style="color: #888; font-size: 14px; margin-bottom: 16px;">📱 Your unique QR Code for mess entry:</p>
                            <img src="cid:qrcode" alt="QR Code" style="width: 250px; height: 250px; border-radius: 12px; border: 3px solid #e0e0e0;" />
                        </div>

                        <div style="background: #f3e5f5; border-radius: 10px; padding: 16px; margin-top: 12px;">
                            <p style="color: #6a1b9a; font-size: 13px; margin: 0 0 8px;"><strong>🔐 Hashed QR Code (SHA256):</strong></p>
                            <code style="background: rgba(0,0,0,0.08); color: #6a1b9a; padding: 8px; border-radius: 6px; display: block; word-break: break-all; font-size: 11px; font-family: monospace;">${hashedQRCode}</code>
                        </div>

                        <div style="background: #fff3cd; border-radius: 10px; padding: 16px; margin-top: 12px;">
                            <p style="color: #856404; font-size: 13px; margin: 0;">⚠️ <strong>Important:</strong> Save this QR code. Show it at the mess counter. Do not share.</p>
                        </div>
                    </div>
                    <div style="background: #1a1a2e; padding: 20px; text-align: center;">
                        <p style="color: rgba(255,255,255,0.5); font-size: 12px; margin: 0;">Mess QR System • IIT Delhi</p>
                    </div>
                </div>
            `,
            attachments: [{
                filename: `mess-qr-${rollNumber}.png`,
                content: base64Data,
                encoding: 'base64',
                cid: 'qrcode',
            }],
        })

        console.log('✅ Registration complete for', studentName)
        res.json({
            success: true,
            message: `Student registered with ₹${Number.isFinite(Number(startingBalance)) ? Number(startingBalance) : DEFAULT_STARTING_BALANCE} & QR emailed!`,
            uniqueId,
            qrPayload,
            hashedQRCode,
        })
    } catch (error) {
        console.error('❌ FULL ERROR:', error)
        res.status(500).json({ success: false, message: error.message })
    }
})

// ===== RECHARGE STUDENT BALANCE =====
app.post('/api/recharge', async (req, res) => {
    try {
        const { studentEmail, amount } = req.body

        if (!studentEmail) {
            return res.status(400).json({ success: false, message: 'Missing studentEmail' })
        }
        if (amount == null) {
            return res.status(400).json({ success: false, message: 'Missing amount' })
        }

        const payload = {
            action: 'recharge',
            studentEmail: String(studentEmail).trim(),
            amount: Number(amount),
        }

        const response = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            redirect: 'follow',
            body: JSON.stringify(payload),
        })

        const text = await response.text()

        let sheetData
        try {
            sheetData = JSON.parse(text)
        } catch {
            return res.status(500).json({
                success: false,
                message: 'Invalid response from Google Sheet API',
                raw: text.slice(0, 300),
            })
        }

        if (!response.ok) {
            return res.status(response.status).json({
                success: false,
                message: sheetData.message || `HTTP error ${response.status}`,
            })
        }

        return res.json(sheetData)
    } catch (err) {
        console.error('❌ /api/recharge error:', err)
        return res.status(500).json({ success: false, message: err.message || 'Server error' })
    }
})

// ===== VERIFY STUDENT & PROCESS MEAL =====
app.post('/api/verify-student', async (req, res) => {
    const { uniqueId, mealCost = 50 } = req.body

    try {
        console.log('🍽️ Verifying student:', uniqueId, 'Meal cost:', mealCost)

        const response = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            redirect: 'follow',
            body: JSON.stringify({
                action: 'verify',
                uniqueId,
                mealCost
            }),
        })

        const contentType = response.headers.get('content-type')
        let data

        if (contentType && contentType.includes('application/json')) {
            data = await response.json()
        } else {
            const text = await response.text()
            try {
                data = JSON.parse(text)
            } catch {
                return res.status(500).json({ valid: false, message: 'Invalid response from Google Sheet' })
            }
        }

        console.log('🍽️ Verify response:', data)
        res.json(data)
    } catch (error) {
        console.error('❌ Verify error:', error.message)
        res.status(500).json({ valid: false, message: error.message })
    }
})

// ===== GET STUDENT INFO =====
app.post('/api/get-student', async (req, res) => {
    const { uniqueId } = req.body

    if (!uniqueId) {
        return res.status(400).json({
            success: false,
            message: 'Missing uniqueId'
        })
    }

    try {
        console.log('👤 Getting student:', uniqueId)

        const response = await fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            redirect: 'follow',
            body: JSON.stringify({
                action: 'getStudent',
                uniqueId: uniqueId,
            }),
        })

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`)
        }

        const contentType = response.headers.get('content-type')
        let sheetData

        if (contentType && contentType.includes('application/json')) {
            sheetData = await response.json()
        } else {
            const textResponse = await response.text()
            console.log('📝 Raw response:', textResponse)

            try {
                sheetData = JSON.parse(textResponse)
            } catch (parseError) {
                console.error('❌ Parse error:', parseError.message)
                return res.status(500).json({
                    success: false,
                    message: 'Invalid response from Google Sheet'
                })
            }
        }

        console.log('📊 Get student response:', JSON.stringify(sheetData, null, 2))

        if (sheetData.success && sheetData.student) {
            res.json({ success: true, student: sheetData.student })
        } else {
            res.status(400).json({
                success: false,
                message: sheetData.message || 'Student not found'
            })
        }
    } catch (error) {
        console.error('❌ Get student error:', error.message)
        res.status(500).json({
            success: false,
            message: 'Server error: ' + error.message
        })
    }
})

// ===== SEND UPDATED QR EMAIL =====
app.post('/api/send-updated-qr', async (req, res) => {
    const { studentEmail, studentName, qrImage, hashedQRCode, reason } = req.body

    if (!studentEmail || !studentName || !qrImage) {
        return res.status(400).json({ success: false, message: 'Missing required fields' })
    }

    try {
        console.log('📧 Sending updated QR to', studentEmail)

        const base64Data = qrImage.replace(/^data:image\/png;base64,/, '')

        const finalHash = hashedQRCode || sha256Hex(qrImage) // fallback hash if not provided

        await transporter.sendMail({
            from: `"Mess QR System" <${GMAIL_USER}>`,
            to: studentEmail,
            subject: '🔄 Your Updated Mess QR Code',
            html: `
                <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f8f9fa; border-radius: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(135deg, #7c5cfc, #5a3de8); padding: 32px; text-align: center;">
                        <h1 style="color: #fff; margin: 0; font-size: 28px;">🔄 Updated QR Code</h1>
                        <p style="color: rgba(255,255,255,0.8); margin-top: 8px;">Your new secure QR code is ready!</p>
                    </div>
                    <div style="padding: 32px;">
                        <h2 style="color: #1a1a2e; margin-bottom: 20px;">Hi, ${studentName}! 👋</h2>
                        <div style="background: #fff; border-radius: 12px; padding: 20px; margin-bottom: 24px; border: 1px solid #e0e0e0;">
                            <p style="color: #1a1a2e; margin: 0 0 12px;"><strong>Reason for Update:</strong></p>
                            <p style="color: #666; margin: 0;">${reason}</p>
                        </div>
                        <div style="text-align: center; margin: 28px 0;">
                            <p style="color: #888; font-size: 14px; margin-bottom: 16px;">📱 Your new QR Code:</p>
                            <img src="cid:qrcode" alt="Updated QR Code" style="width: 250px; height: 250px; border-radius: 12px; border: 3px solid #e0e0e0;" />
                        </div>
                        <div style="background: #f3e5f5; border-radius: 10px; padding: 16px; margin-top: 16px;">
                            <p style="color: #6a1b9a; font-size: 13px; margin: 0 0 8px;"><strong>🔐 Hashed QR Code (SHA256):</strong></p>
                            <code style="background: rgba(0,0,0,0.1); color: #6a1b9a; padding: 8px; border-radius: 6px; display: block; word-break: break-all; font-size: 11px; font-family: monospace;">${finalHash}</code>
                        </div>
                        <div style="background: #e8f5e9; border-radius: 10px; padding: 16px; margin-top: 12px;">
                            <p style="color: #2e7d32; font-size: 13px; margin: 0;">✅ <strong>Status:</strong> Old QR code has been invalidated. Use only this new code.</p>
                        </div>
                        <div style="background: #fff3cd; border-radius: 10px; padding: 16px; margin-top: 12px;">
                            <p style="color: #856404; font-size: 13px; margin: 0;">⚠️ <strong>Important:</strong> Save this new QR code. Show it at the mess counter. Do not share.</p>
                        </div>
                    </div>
                    <div style="background: #1a1a2e; padding: 20px; text-align: center;">
                        <p style="color: rgba(255,255,255,0.5); font-size: 12px; margin: 0;">Mess QR System • IIT Delhi</p>
                    </div>
                </div>
            `,
            attachments: [{
                filename: `mess-qr-updated-${Date.now()}.png`,
                content: base64Data,
                encoding: 'base64',
                cid: 'qrcode',
            }],
        })

        console.log('✅ Updated QR sent to', studentEmail)
        res.json({ success: true, message: 'Updated QR code sent to email!' })

    } catch (error) {
        console.error('❌ Email error:', error.message)
        res.status(500).json({ success: false, message: error.message })
    }
})

// ===== GENERATE UPDATED QR (ID + HASH) + UPDATE SHEET (invalidate old) =====
app.post('/api/generate-qr', async (req, res) => {
    const { studentEmail, oldUniqueId, reason } = req.body

    if (!studentEmail) {
        return res.status(400).json({ success: false, message: 'Missing studentEmail' })
    }

    try {
        const uniqueId = newUniqueIdFor(studentEmail)

        // QR payload used by your scanner (RechargePage uses JSON.parse then parsed.id)
        const qrPayload = JSON.stringify({ id: uniqueId })

        const hashedQRCode = sha256Hex(qrPayload)

        // OPTIONAL but recommended (invalidate old QR): tell Apps Script to update uniqueId in sheet.
        // This requires your Apps Script to implement action: "updateQr"
        // If Apps Script doesn't have it yet, we won't hard-fail; we’ll return generated data anyway.
        let sheetUpdate = null
        try {
            const sheetRes = await fetch(APPS_SCRIPT_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                redirect: 'follow',
                body: JSON.stringify({
                    action: 'updateQr',
                    studentEmail: String(studentEmail).trim(),
                    oldUniqueId: oldUniqueId ? String(oldUniqueId).trim() : '',
                    newUniqueId: uniqueId,
                    reason: reason || '',
                    hashedQRCode,
                }),
            })

            const text = await sheetRes.text()
            try {
                sheetUpdate = JSON.parse(text)
            } catch {
                sheetUpdate = { success: false, message: 'Sheet update returned non-JSON', raw: text.slice(0, 200) }
            }
        } catch (e) {
            sheetUpdate = { success: false, message: 'Sheet update call failed', error: e.message }
        }

        return res.json({
            success: true,
            message: 'QR generated',
            uniqueId,
            qrPayload,
            hashedQRCode,
            sheetUpdate, // helpful for debugging
        })
    } catch (error) {
        console.error('❌ /api/generate-qr error:', error)
        return res.status(500).json({ success: false, message: error.message })
    }
})

app.listen(PORT, () => {
    console.log(`✅ Mess QR Server running on http://localhost:${PORT}`)
    console.log(`📄 Apps Script URL configured`)
    console.log(`📧 Gmail: ${GMAIL_USER}`)
})


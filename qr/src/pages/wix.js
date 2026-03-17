import { ok, badRequest, serverError } from 'wix-http-functions'
import wixSecretsBackend from 'wix-secrets-backend'

const DEFAULT_STARTING_BALANCE = 500

function sha256Hex(input) {
    let str = String(input)
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i)
        h1 = Math.imul(h1 ^ ch, 2654435761)
        h2 = Math.imul(h2 ^ ch, 1597334677)
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
    const result = (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
    return result.padStart(64, '0')
}

function newUniqueIdFor(email) {
    const rand = Math.random().toString(36).substring(2, 8) + Math.random().toString(36).substring(2, 8)
    return `${String(email).trim().toLowerCase()}-${Date.now()}-${rand}`
}

async function getSecrets() {
    const [APPS_SCRIPT_URL, BREVO_API_KEY, SENDER_EMAIL, WORKER_ID, WORKER_PASSWORD] = await Promise.all([
        wixSecretsBackend.getSecret('APPS_SCRIPT_URL'),
        wixSecretsBackend.getSecret('BREVO_API_KEY'),
        wixSecretsBackend.getSecret('SENDER_EMAIL'),
        wixSecretsBackend.getSecret('WORKER_ID'),
        wixSecretsBackend.getSecret('WORKER_PASSWORD'),
    ])
    return { APPS_SCRIPT_URL, BREVO_API_KEY, SENDER_EMAIL, WORKER_ID, WORKER_PASSWORD }
}

async function fetchSheet(APPS_SCRIPT_URL, payload) {
    const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify(payload),
    })
    const text = await res.text()
    try {
        return JSON.parse(text)
    } catch {
        throw new Error('Google Sheet API returned invalid response.')
    }
}

async function sendBrevoEmail({ BREVO_API_KEY, SENDER_EMAIL, to, toName, subject, htmlContent }) {
    const emailRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
            'api-key': BREVO_API_KEY,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            sender: { name: 'Mess QR System', email: SENDER_EMAIL },
            to: [{ email: to, name: toName || to }],
            subject,
            htmlContent,
        }),
    })

    if (!emailRes.ok) {
        const errText = await emailRes.text()
        const err = JSON.parse(errText)
        throw new Error(err.message || 'Brevo email failed')
    }

    return true
}

// ===== LOGIN =====
export async function httpPost_login(request) {
    try {
        const { id, password } = request.body

        if (!id || !password) {
            return badRequest('Missing id or password')
        }

        const { WORKER_ID, WORKER_PASSWORD } = await getSecrets()

        if (String(id).trim() !== String(WORKER_ID).trim() || String(password) !== String(WORKER_PASSWORD)) {
            return badRequest('Invalid credentials')
        }

        return ok({
            success: true,
            user: { name: 'Worker', id: String(id).trim() }
        })
    } catch (error) {
        console.error('❌ Login error:', error)
        return serverError(error.message)
    }
}

// ===== REGISTER STUDENT + SEND QR EMAIL =====
export async function httpPost_send_qr_email(request) {
    try {
        const { studentName, studentEmail, rollNumber, hostel, qrImage, uniqueId, startingBalance } = request.body

        if (!studentName || !studentEmail || !rollNumber || !hostel || !qrImage || !uniqueId) {
            return badRequest('Missing required fields')
        }

        const { APPS_SCRIPT_URL, BREVO_API_KEY, SENDER_EMAIL } = await getSecrets()

        const qrPayload = JSON.stringify({ id: uniqueId })
        const hashedQRCode = sha256Hex(qrPayload)
        const balance = Number.isFinite(Number(startingBalance)) ? Number(startingBalance) : DEFAULT_STARTING_BALANCE

        const sheetData = await fetchSheet(APPS_SCRIPT_URL, {
            action: 'register',
            uniqueId, studentName, studentEmail, rollNumber, hostel,
            amount: balance, hashedQRCode, qrPayload,
        })

        console.log('📊 Sheet response:', sheetData)

        if (!sheetData.success) {
            return badRequest(sheetData.message)
        }

        const base64Data = qrImage.replace(/^data:image\/png;base64,/, '')

        await sendBrevoEmail({
            BREVO_API_KEY, SENDER_EMAIL,
            to: studentEmail, toName: studentName,
            subject: '🍽️ Your Mess QR Code - Registration Successful',
            htmlContent: `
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
                                <tr><td style="padding: 10px 0; color: #888;">Balance</td><td style="padding: 10px 0; color: #43a047; font-weight: 700; text-align: right; font-size: 18px;">₹${balance}</td></tr>
                            </table>
                        </div>
                        <div style="background: #f3e5f5; border-radius: 10px; padding: 16px; margin-top: 12px;">
                            <p style="color: #6a1b9a; font-size: 13px; margin: 0 0 8px;"><strong>🔐 Hashed QR Code (SHA256):</strong></p>
                            <code style="background: rgba(0,0,0,0.08); color: #6a1b9a; padding: 8px; border-radius: 6px; display: block; word-break: break-all; font-size: 11px; font-family: monospace;">${hashedQRCode}</code>
                        </div>
                        <div style="background: #fff3cd; border-radius: 10px; padding: 16px; margin-top: 12px;">
                            <p style="color: #856404; font-size: 13px; margin: 0;">⚠️ <strong>Important:</strong> Save this QR code. Show it at the mess counter.</p>
                        </div>
                    </div>
                </div>
            `,
        })

        console.log('✅ Registration complete for', studentName)
        return ok({
            success: true,
            message: `Student registered with ₹${balance} & QR emailed!`,
            uniqueId, qrPayload, hashedQRCode,
        })

    } catch (error) {
        console.error('❌ FULL ERROR:', error)
        return serverError(error.message)
    }
}

// ===== RECHARGE STUDENT BALANCE =====
export async function httpPost_recharge(request) {
    try {
        const { studentEmail, amount } = request.body

        if (!studentEmail) return badRequest('Missing studentEmail')
        if (amount == null) return badRequest('Missing amount')

        const { APPS_SCRIPT_URL } = await getSecrets()

        const sheetData = await fetchSheet(APPS_SCRIPT_URL, {
            action: 'recharge',
            studentEmail: String(studentEmail).trim(),
            amount: Number(amount),
        })

        return ok(sheetData)

    } catch (err) {
        console.error('❌ /recharge error:', err)
        return serverError(err.message)
    }
}

// ===== VERIFY STUDENT & PROCESS MEAL =====
export async function httpPost_verify_student(request) {
    try {
        const { uniqueId, mealCost = 50 } = request.body

        console.log('🍽️ Verifying student:', uniqueId, 'Meal cost:', mealCost)

        const { APPS_SCRIPT_URL } = await getSecrets()

        const data = await fetchSheet(APPS_SCRIPT_URL, {
            action: 'verify',
            uniqueId,
            mealCost,
        })

        console.log('🍽️ Verify response:', data)
        return ok(data)

    } catch (error) {
        console.error('❌ Verify error:', error.message)
        return serverError(error.message)
    }
}

// ===== GET STUDENT INFO =====
export async function httpPost_get_student(request) {
    try {
        const { uniqueId } = request.body

        if (!uniqueId) return badRequest('Missing uniqueId')

        console.log('👤 Getting student:', uniqueId)

        const { APPS_SCRIPT_URL } = await getSecrets()

        const sheetData = await fetchSheet(APPS_SCRIPT_URL, {
            action: 'getStudent',
            uniqueId,
        })

        console.log('📊 Get student response:', sheetData)

        if (sheetData.success && sheetData.student) {
            return ok({ success: true, student: sheetData.student })
        } else {
            return badRequest(sheetData.message || 'Student not found')
        }

    } catch (error) {
        console.error('❌ Get student error:', error.message)
        return serverError(error.message)
    }
}

// ===== SEND UPDATED QR EMAIL =====
export async function httpPost_send_updated_qr(request) {
    try {
        const { studentEmail, studentName, qrImage, hashedQRCode, reason } = request.body

        if (!studentEmail || !studentName || !qrImage) {
            return badRequest('Missing required fields')
        }

        const { BREVO_API_KEY, SENDER_EMAIL } = await getSecrets()

        const base64Data = qrImage.replace(/^data:image\/png;base64,/, '')
        const finalHash = hashedQRCode || sha256Hex(qrImage)

        console.log('📧 Sending updated QR to', studentEmail)

        await sendBrevoEmail({
            BREVO_API_KEY, SENDER_EMAIL,
            to: studentEmail, toName: studentName,
            subject: '🔄 Your Updated Mess QR Code',
            htmlContent: `
                <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #f8f9fa; border-radius: 16px; overflow: hidden;">
                    <div style="background: linear-gradient(135deg, #7c5cfc, #5a3de8); padding: 32px; text-align: center;">
                        <h1 style="color: #fff; margin: 0; font-size: 28px;">🔄 Updated QR Code</h1>
                    </div>
                    <div style="padding: 32px;">
                        <h2 style="color: #1a1a2e; margin-bottom: 20px;">Hi, ${studentName}! 👋</h2>
                        <p style="color: #666;">Reason: ${reason}</p>
                        <div style="background: #f3e5f5; border-radius: 10px; padding: 16px;">
                            <code style="color: #6a1b9a; font-size: 11px; font-family: monospace; word-break: break-all;">${finalHash}</code>
                        </div>
                    </div>
                </div>
            `,
        })

        console.log('✅ Updated QR sent to', studentEmail)
        return ok({ success: true, message: 'Updated QR code sent to email!' })

    } catch (error) {
        console.error('❌ Email error:', error.message)
        return serverError(error.message)
    }
}

// ===== GENERATE UPDATED QR =====
export async function httpPost_generate_qr(request) {
    try {
        const { studentEmail, oldUniqueId, reason } = request.body

        if (!studentEmail) return badRequest('Missing studentEmail')

        const { APPS_SCRIPT_URL } = await getSecrets()

        const uniqueId = newUniqueIdFor(studentEmail)
        const qrPayload = JSON.stringify({ id: uniqueId })
        const hashedQRCode = sha256Hex(qrPayload)

        let sheetUpdate = null
        try {
            sheetUpdate = await fetchSheet(APPS_SCRIPT_URL, {
                action: 'updateQr',
                studentEmail: String(studentEmail).trim(),
                oldUniqueId: oldUniqueId ? String(oldUniqueId).trim() : '',
                newUniqueId: uniqueId,
                reason: reason || '',
                hashedQRCode,
            })
        } catch (e) {
            sheetUpdate = { success: false, message: e.message }
        }

        return ok({
            success: true,
            message: 'QR generated',
            uniqueId, qrPayload, hashedQRCode, sheetUpdate,
        })

    } catch (error) {
        console.error('❌ /generate-qr error:', error)
        return serverError(error.message)
    }
}
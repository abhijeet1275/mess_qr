import QRCode from 'qrcode'
import { v4 as uuidv4 } from 'uuid'

export const generateStudentQR = async (studentData) => {
    const uniqueId = uuidv4()

    const qrPayload = JSON.stringify({
        id: uniqueId,
        name: studentData.name,
        email: studentData.email,
        roll: studentData.roll,
        hostel: studentData.hostel,
        type: studentData.type,
        registeredAt: new Date().toISOString(),
    })

    // Generate QR code as data URL (base64 image)
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
        width: 400,
        margin: 2,
        color: {
            dark: '#1a1a2e',
            light: '#ffffff',
        },
    })

    return { qrDataUrl, uniqueId }
}
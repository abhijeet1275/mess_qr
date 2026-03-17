// ✅ Single source of truth for all API calls

const API_BASE = import.meta.env.VITE_API_BASE || 'https://lkhondaofficial.wixsite.com/shiva-website/_functions'

export const API_ENDPOINTS = {
    LOGIN: `${API_BASE}/login`,
    SEND_QR_EMAIL: `${API_BASE}/send_qr_email`,
    RECHARGE: `${API_BASE}/recharge`,
    VERIFY_STUDENT: `${API_BASE}/verify_student`,
    GET_STUDENT: `${API_BASE}/get_student`,
    SEND_UPDATED_QR: `${API_BASE}/send_updated_qr`,
    GENERATE_QR: `${API_BASE}/generate_qr`,
}

export default API_BASE
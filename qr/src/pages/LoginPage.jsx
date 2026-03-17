import { useState } from 'react'
import { API_ENDPOINTS } from '../config/api'

function LoginPage({ onLogin }) {
    const [id, setId] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        if (!id || !password) {
            setError('Please fill in all fields.')
            return
        }

        setLoading(true)
        try {
            const res = await fetch(API_ENDPOINTS.LOGIN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, password }),
            })

            const data = await res.json().catch(() => ({}))

            if (!res.ok || !data.success) {
                setError(data.message || 'Invalid credentials')
                return
            }

            onLogin(data.user)
        } catch (err) {
            setError(err.message || 'Server not reachable')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="app-container">
            <div className="login-card">
                <div className="login-header">
                    <div className="login-logo">🍽️</div>
                    <h1>Mess QR</h1>
                    <p>Mess worker login portal</p>
                </div>

                {error && (
                    <div className="error-message">
                        <span>⚠️</span>
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Worker ID</label>
                        <div className="input-wrapper">
                            <span className="input-icon">🪪</span>
                            <input
                                type="text"
                                placeholder="Enter worker id"
                                value={id}
                                onChange={(e) => setId(e.target.value)}
                                autoComplete="username"
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label>Password</label>
                        <div className="input-wrapper">
                            <span className="input-icon">🔒</span>
                            <input
                                type="password"
                                placeholder="Enter password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="current-password"
                            />
                        </div>
                    </div>

                    <button type="submit" className="login-btn" disabled={loading}>
                        {loading ? '⏳ Signing in...' : 'Sign In'}
                    </button>
                </form>
            </div>
        </div>
    )
}

export default LoginPage
import { useState } from 'react'
import './App.css'
import { OrderQueueProvider } from './context/OrderQueueContext'
import LoginPage from './pages/LoginPage'
import MealTypePage from './pages/MealTypePage'
import ScannerPage from './pages/ScannerPage'
import ExtraMessingPage from './pages/ExtraMessingPage'
import RechargePage from './pages/RechargePage'
import UpdateQRPage from './pages/UpdateQRPage'

function App() {
  const [page, setPage] = useState('login')
  const [user, setUser] = useState(null)
  const [mealType, setMealType] = useState(null)

  const handleLogin = (userData) => {
    setUser(userData)
    setPage('mealType')
  }

  const handleMealSelect = (type) => {
    if (type === 'extra-messing') {
      setPage('extra-messing')
    } else {
      setMealType(type)
      setPage('scanner')
    }
  }

  const handleLogout = () => {
    setUser(null)
    setMealType(null)
    setPage('login')
  }

  return (
    <OrderQueueProvider>
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
        <div style={{ flex: 1 }}>
          {page === 'login' && <LoginPage onLogin={handleLogin} />}
          {page === 'mealType' && (
            <MealTypePage
              user={user}
              onSelect={handleMealSelect}
              onLogout={handleLogout}
              onRecharge={() => setPage('recharge')}
              onUpdateQR={() => setPage('update-qr')}
            />
          )}
          {page === 'extra-messing' && (
            <ExtraMessingPage onBack={() => setPage('mealType')} />
          )}
          {page === 'scanner' && (
            <ScannerPage
              user={user}
              mealType={mealType}
              onBack={() => setPage('mealType')}
            />
          )}
          {page === 'recharge' && (
            <RechargePage onBack={() => setPage('mealType')} />
          )}
          {page === 'update-qr' && (
            <UpdateQRPage user={user} onBack={() => setPage('mealType')} />
          )}
        </div>

        {/* Footer Section */}
        <footer style={{
          textAlign: 'center',
          padding: '1.5rem',
          color: '#666',
          fontSize: '0.85rem',
          backgroundColor: '#f8f9fa',
          borderTop: '1px solid #eaeaea',
          marginTop: 'auto'
        }}>
          <p style={{ margin: '0 0 0.4rem 0', fontWeight: 'bold' }}>
            &copy; {new Date().getFullYear()} Mess QR Management System
          </p>
          <p style={{ margin: '0' }}>
            Developed by: Abhijeet Kumar, 2023MT10428 | Kushagrah Jain, 2023ME10403
          </p>
        </footer>
      </div>
    </OrderQueueProvider>
  )
}

export default App
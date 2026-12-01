import { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { API } from './config'
import Login from './Login'
import SuperAdminDashboard from './pages/SuperAdminDashboard'
import HRDashboard from './pages/HRDashboard'
import TeamLeaderDashboard from './TeamLeaderDashboard'
import EmployeeDashboard from './pages/EmployeeDashboard'
import ITDashboard from './pages/ITDashboard'
import NotFound from './NotFound'

function App() {
  useEffect(() => {
    const pingHealth = () => {
      fetch(`${API}/api/health`, { method: 'GET', mode: 'cors' }).catch(() => {});
    };
    // Warm up Render immediately when the site opens, then keep it warm every 10 minutes
    pingHealth();
    const timer = setInterval(pingHealth, 10 * 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/super-admin" element={<SuperAdminDashboard />} />
        <Route path="/admin" element={<SuperAdminDashboard />} />
        <Route path="/hr" element={<HRDashboard />} />
        <Route path="/team-leader" element={<TeamLeaderDashboard />} />
        <Route path="/employee" element={<EmployeeDashboard />} />
        <Route path="/intern" element={<EmployeeDashboard />} />
        <Route path="/it" element={<ITDashboard />} />
        {/* Backwards-compatible aliases */}
        <Route path="/dashboard" element={<Navigate to="/super-admin" replace />} />
        <Route path="/intern-login" element={<Navigate to="/" replace />} />
        {/* Catch-all 404 for any unknown URL */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  )
}

export default App

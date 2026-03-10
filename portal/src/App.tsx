import { useState, useEffect } from 'react'
import { Building2, Users, ClipboardList, LayoutDashboard, LogOut } from 'lucide-react'
import { supabase } from './supabaseClient'
import AshramsManagement from './components/AshramsManagement'
import BACESManagement from './components/BACESManagement'
import AllotmentEngine from './components/AllotmentEngine'
import Dashboard from './components/Dashboard'
import Login from './components/Login'

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'ashrams', label: 'Ashrams', icon: Building2 },
    { id: 'baces', label: 'BACES', icon: Users },
    { id: 'allotments', label: 'Allotments', icon: ClipboardList },
  ]

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return <Dashboard />
      case 'ashrams': return <AshramsManagement />
      case 'baces': return <BACESManagement />
      case 'allotments': return <AllotmentEngine />
      default: return <Dashboard />
    }
  }

  if (loading) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center">Loading...</div>
  }

  if (!session) {
    return <Login onLogin={() => { }} />
  }

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
        <div className="p-6">
          <h2 className="text-xl font-bold text-indigo-600">Ashram Portal</h2>
        </div>
        <nav className="mt-6 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center px-6 py-3 text-sm font-medium transition-colors ${isActive
                  ? 'bg-indigo-50 text-indigo-700 border-r-4 border-indigo-700'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`}
              >
                <Icon className="w-5 h-5 mr-3" />
                {item.label}
              </button>
            )
          })}
        </nav>
        <div className="p-4 border-t border-gray-200">
          <button
            onClick={handleLogout}
            className="w-full flex items-center px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        {renderContent()}
      </main>
    </div>
  )
}

export default App

import { useState, useEffect } from 'react'
import { Building2, Users, ClipboardList, LayoutDashboard, LogOut, Menu, X, PieChart } from 'lucide-react'
import { supabase } from './supabaseClient'
import AshramsManagement from './components/AshramsManagement'
import BACESManagement from './components/BACESManagement'
import AllotmentEngine from './components/AllotmentEngine'
import Dashboard from './components/Dashboard'
import Login from './components/Login'
import SpacePlanner from './components/SpacePlanner'
import OccupancyReports from './components/OccupancyReports'

function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)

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
    { id: 'space', label: 'Space Planner', icon: Building2 },
    { id: 'reports', label: 'Occupancy Reports', icon: PieChart },
  ]

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return <Dashboard />
      case 'ashrams': return <AshramsManagement />
      case 'baces': return <BACESManagement />
      case 'allotments': return <AllotmentEngine />
      case 'space': return <SpacePlanner />
      case 'reports': return <OccupancyReports />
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
    <div className="flex h-screen bg-gray-50 text-gray-900 overflow-hidden relative">
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-200 flex flex-col transition-transform duration-300 transform
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        lg:relative lg:translate-x-0
      `}>
        <div className="p-6 flex justify-between items-center">
          <h2 className="text-xl font-bold text-indigo-600">Ashram Portal</h2>
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden p-2 text-gray-500 hover:bg-gray-100 rounded">
            <X className="w-6 h-6" />
          </button>
        </div>
        <nav className="mt-6 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id)
                  setIsSidebarOpen(false)
                }}
                className={`w-full flex items-center px-6 py-4 text-sm font-semibold transition-all ${isActive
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
            className="w-full flex items-center px-4 py-3 text-sm font-semibold text-red-600 hover:bg-red-50 rounded-xl transition-all"
          >
            <LogOut className="w-5 h-5 mr-3" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="lg:hidden h-16 bg-white border-b border-gray-200 flex items-center px-4 justify-between shrink-0">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            <Menu className="w-6 h-6" />
          </button>
          <h1 className="text-lg font-bold text-indigo-600">Ashram Portal</h1>
          <div className="w-8" /> {/* Placeholder for balance */}
        </header>

        <main className="flex-1 overflow-auto bg-gray-50 relative">
          {renderContent()}
        </main>
      </div>
    </div>
  )
}

export default App

import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabaseClient'
import { Building2, Users, CheckCircle, Download, Database, Upload } from 'lucide-react'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'
import * as xlsx from 'xlsx'

export default function Dashboard() {
    const [loading, setLoading] = useState(true)
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [dataState, setDataState] = useState({
        baces: [] as any[],
        ashrams: [] as any[],
        rooms: [] as any[],
        allotments: [] as any[]
    })
    const [stats, setStats] = useState({
        totalBaces: 0,
        totalDevotees: 0,
        totalAshrams: 0,
        totalCapacity: 0,
        allocatedCapacity: 0,
        totalRooms: 0,
        usedRooms: 0
    })

    useEffect(() => {
        fetchMetrics()
    }, [])

    async function fetchMetrics() {
        setLoading(true)
        const [bacesRes, ashramsRes, roomsRes, allotRes] = await Promise.all([
            supabase.from('baces').select('*'),
            supabase.from('ashrams').select('*'),
            supabase.from('rooms').select('*'),
            supabase.from('allotments').select('*')
        ])

        const baces = bacesRes.data || []
        const rooms = roomsRes.data || []
        const allotments = allotRes.data || []

        const ashrams = ashramsRes.data || []

        const totalDevotees = baces.reduce((sum, b) => sum + b.congregation + b.youth_prabhujis + b.youth_matajis, 0)
        const totalCapacity = rooms.reduce((sum, r) => sum + r.capacity_seats, 0)

        const usedRoomIds = allotments.map(a => a.room_id)
        const allocatedCapacity = rooms
            .filter(r => usedRoomIds.includes(r.id))
            .reduce((sum, r) => sum + r.capacity_seats, 0)

        setDataState({ baces, ashrams, rooms, allotments })

        setStats({
            totalBaces: baces.length,
            totalDevotees,
            totalAshrams: ashrams.length,
            totalCapacity,
            allocatedCapacity,
            totalRooms: rooms.length,
            usedRooms: usedRoomIds.length
        })
        setLoading(false)
    }

    const getOccupiedSeats = (roomId: string) => {
        return dataState.allotments
            .filter(a => a.room_id === roomId)
            .reduce((sum, a) => {
                const r = dataState.rooms.find(rm => rm.id === roomId)
                return sum + (a.seats_allotted || (r?.capacity_seats || 0))
            }, 0)
    }

    const handleFileUpload = async (e: any) => {
        const file = e.target.files[0]
        if (!file) return

        setLoading(true)
        const reader = new FileReader()
        reader.onload = async (evt) => {
            try {
                const bstr = evt.target?.result
                const wb = xlsx.read(bstr, { type: 'binary' })
                const wsname = wb.SheetNames[0]
                const ws = wb.Sheets[wsname]
                const data = xlsx.utils.sheet_to_json(ws)

                // This parser looks specifically for the 'Bases.xlsx' format we created
                const newBaces = data
                    .filter((row: any) => row['Base Name'] && row['Base Name'] !== 'SUM OF CONGREGATION' && !row['Base Name'].includes('---') && !row['Base Name'].includes('TOTAL'))
                    .map((row: any) => ({
                        name: row['Base Name'],
                        congregation: parseInt(row['Congregation']) || 0,
                        youth_prabhujis: parseInt(row['Youth (Boys/Prabhujis)']) || 0,
                        youth_matajis: parseInt(row['Youth (Girls/Matajis)']) || 0
                    }))

                if (newBaces.length > 0) {
                    const { error } = await supabase.from('baces').insert(newBaces)
                    if (error) {
                        console.error("Error inserting imported baces:", error)
                        alert("Error importing data.")
                    } else {
                        alert(`Successfully imported ${newBaces.length} BACES!`)
                        fetchMetrics()
                    }
                }
            } catch (err) {
                console.error("Parse error:", err)
                alert("Failed to parse the Excel file. Please ensure it matches the generated format.")
            }
            setLoading(false)
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
        reader.readAsBinaryString(file)
    }

    async function handleExport() {
        // 1. Fetch complete data
        const [bacesRes, ashramsRes, roomsRes, allotRes] = await Promise.all([
            supabase.from('baces').select('*'),
            supabase.from('ashrams').select('*'),
            supabase.from('rooms').select('*'),
            supabase.from('allotments').select('*')
        ])

        const baces = bacesRes.data || []
        const ashrams = ashramsRes.data || []
        const rooms = roomsRes.data || []
        const allotments = allotRes.data || []

        // 2. Build Excel
        const workbook = new ExcelJS.Workbook()
        const worksheet = workbook.addWorksheet('Live Allotment Data')

        worksheet.columns = [
            { header: 'BACE Name', key: 'bace', width: 25 },
            { header: 'Required Capacity (Cong+Matajis)', key: 'required', width: 35 },
            { header: 'Assigned Ashram', key: 'ashram', width: 25 },
            { header: 'Total Assigned Capacity', key: 'capacity', width: 25 },
            { header: 'Seats Left (Empty Beds)', key: 'left', width: 25 },
        ]

        // 3. Process Logic map through BACES
        baces.forEach(bace => {
            const baceAllots = allotments.filter(a => a.bace_id === bace.id)
            if (baceAllots.length === 0) return // Skip unallocated

            // Calculate assignment metrics
            const requiredCap = bace.congregation + bace.youth_matajis

            let totalCap = 0
            let ashramNames = new Set()

            baceAllots.forEach(a => {
                const room = rooms.find(r => r.id === a.room_id)
                if (room) {
                    totalCap += room.capacity_seats
                    const ashram = ashrams.find(ash => ash.id === room.ashram_id)
                    if (ashram) ashramNames.add(ashram.name)
                }
            })

            worksheet.addRow({
                bace: bace.name,
                required: requiredCap,
                ashram: Array.from(ashramNames).join(', '),
                capacity: totalCap,
                left: totalCap - requiredCap
            })
        })

        // Styling
        worksheet.getRow(1).font = { bold: true }

        // Save
        const buffer = await workbook.xlsx.writeBuffer()
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
        saveAs(blob, `Live_Allotments_${new Date().toISOString().split('T')[0]}.xlsx`)
    }

    if (loading) return <div className="p-8 text-gray-500 flex justify-center items-center h-full">Loading Dashboard Metrics...</div>

    return (
        <div className="p-4 md:p-6 h-full flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-gray-200 gap-4">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-gray-800">Overview Dashboard</h1>
                    <p className="text-sm text-gray-500 mt-1">Global metrics for ashrams, BACES, and live allocations.</p>
                </div>
                <div className="flex w-full lg:w-auto">
                    <button
                        onClick={handleExport}
                        className="w-full lg:w-auto bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-md flex justify-center items-center active:scale-95 text-sm md:text-base"
                    >
                        <Download className="w-5 h-5 mr-2" /> Export Live Status
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">

                {/* Metric 1 */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Total Capacity</p>
                            <h3 className="text-3xl font-bold text-gray-800 mt-2">{stats.totalCapacity} <span className="text-base font-normal text-gray-500">beds</span></h3>
                        </div>
                        <div className="p-3 bg-blue-50 text-blue-600 rounded-lg">
                            <Database className="w-6 h-6" />
                        </div>
                    </div>
                </div>

                {/* Metric 2 */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Allocated Beds</p>
                            <h3 className="text-3xl font-bold text-gray-800 mt-2">{stats.allocatedCapacity} <span className="text-base font-normal text-gray-500">beds</span></h3>
                        </div>
                        <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
                            <CheckCircle className="w-6 h-6" />
                        </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-gray-100 text-sm text-gray-500">
                        {stats.totalCapacity - stats.allocatedCapacity} beds remaining
                    </div>
                </div>

                {/* Metric 3 */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Registered BACES</p>
                            <h3 className="text-3xl font-bold text-gray-800 mt-2">{stats.totalBaces}</h3>
                        </div>
                        <div className="p-3 bg-green-50 text-green-600 rounded-lg">
                            <Users className="w-6 h-6" />
                        </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-gray-100 text-sm text-gray-500">
                        Representing {stats.totalDevotees} devotees
                    </div>
                </div>

                {/* Metric 4 */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                    <div className="flex justify-between items-start">
                        <div>
                            <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide">Total Ashrams</p>
                            <h3 className="text-3xl font-bold text-gray-800 mt-2">{stats.totalAshrams}</h3>
                        </div>
                        <div className="p-3 bg-orange-50 text-orange-600 rounded-lg">
                            <Building2 className="w-6 h-6" />
                        </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-gray-100 text-sm text-gray-500">
                        {stats.usedRooms} / {stats.totalRooms} rooms in use
                    </div>
                </div>

            </div>
        </div>
    )
}

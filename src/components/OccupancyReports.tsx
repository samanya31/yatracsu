import { useState, useEffect } from 'react'
import { supabase } from '../supabaseClient'
import { PieChart, Users, Building, ChevronRight, CheckCircle, AlertCircle, Download } from 'lucide-react'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'

export default function OccupancyReports() {
    const [loading, setLoading] = useState(true)
    const [activeTab, setActiveTab] = useState<'ashram' | 'bace'>('ashram')

    const [baces, setBaces] = useState<any[]>([])
    const [ashrams, setAshrams] = useState<any[]>([])
    const [rooms, setRooms] = useState<any[]>([])
    const [allotments, setAllotments] = useState<any[]>([])

    useEffect(() => {
        fetchData()
    }, [])

    async function fetchData() {
        setLoading(true)
        const [bacesRes, ashramsRes, roomsRes, allotRes] = await Promise.all([
            supabase.from('baces').select('*').order('name', { ascending: true }),
            supabase.from('ashrams').select('*').order('name', { ascending: true }),
            supabase.from('rooms').select('*'),
            supabase.from('allotments').select('*')
        ])

        if (bacesRes.data) setBaces(bacesRes.data)
        if (ashramsRes.data) setAshrams(ashramsRes.data)
        if (roomsRes.data) setRooms(roomsRes.data)
        if (allotRes.data) setAllotments(allotRes.data)

        setLoading(false)
    }

    // Helper: Calculate occupied seats in a room
    const getOccupiedSeats = (roomId: string) => {
        return allotments
            .filter(a => a.room_id === roomId)
            .reduce((sum, a) => {
                const r = rooms.find(rm => rm.id === roomId)
                return sum + (a.seats_allotted || (r?.capacity_seats || 0))
            }, 0)
    }

    const handleExport = async () => {
        const workbook = new ExcelJS.Workbook()

        // --- Sheet 1: By Ashram ---
        const ashramSheet = workbook.addWorksheet('By Ashram')
        ashramSheet.columns = [
            { header: 'Ashram Name', key: 'name', width: 25 },
            { header: 'Total Rooms', key: 'rooms', width: 15 },
            { header: 'Total Capacity', key: 'capacity', width: 20 },
            { header: 'Occupied Seats', key: 'occupied', width: 20 },
            { header: 'Resident BACES (Seats)', key: 'baces', width: 50 },
        ]

        ashrams.forEach(ashram => {
            const ashramRooms = rooms.filter(r => r.ashram_id === ashram.id)
            const ashramRoomIds = ashramRooms.map(r => r.id)
            const totalAshramCapacity = ashramRooms.reduce((sum, r) => sum + r.capacity_seats, 0)
            const totalOccupied = ashramRoomIds.reduce((sum, roomId) => sum + getOccupiedSeats(roomId), 0)

            const ashramAllotments = allotments.filter(a => ashramRoomIds.includes(a.room_id))
            const bacesInAshram = new Map<string, number>() // baceId -> totalSeats
            ashramAllotments.forEach(allot => {
                const r = rooms.find(rm => rm.id === allot.room_id)
                const seats = allot.seats_allotted || (r?.capacity_seats || 0)
                bacesInAshram.set(allot.bace_id, (bacesInAshram.get(allot.bace_id) || 0) + seats)
            })

            const bacesList = Array.from(bacesInAshram.entries()).map(([baceId, seats]) => {
                const bace = baces.find(b => b.id === baceId)
                return `${bace?.name || 'Unknown'} (${seats} seats)`
            }).join(', ')

            ashramSheet.addRow({
                name: ashram.name,
                rooms: ashramRooms.length,
                capacity: totalAshramCapacity,
                occupied: totalOccupied,
                baces: bacesList || 'None'
            })
        })
        ashramSheet.getRow(1).font = { bold: true }

        // --- Sheet 2: By BACE ---
        const baceSheet = workbook.addWorksheet('By BACE')
        baceSheet.columns = [
            { header: 'BACE Name', key: 'name', width: 35 },
            { header: 'Target Capacity', key: 'target', width: 20 },
            { header: 'Allocated Capacity', key: 'allocated', width: 20 },
            { header: 'Status', key: 'status', width: 25 },
            { header: 'Ashram Locations (Seats)', key: 'locations', width: 50 },
        ]

        baces.filter(b => b.name !== 'SUM OF CONGREGATION' && !b.name.includes('---')).forEach(bace => {
            const targetCapacity = bace.congregation + bace.youth_matajis + bace.youth_prabhujis
            if (targetCapacity === 0) return

            const baceAllotments = allotments.filter(a => a.bace_id === bace.id)
            const allocatedCapacity = baceAllotments.reduce((sum, a) => {
                const r = rooms.find(rm => rm.id === a.room_id)
                return sum + (a.seats_allotted || (r?.capacity_seats || 0))
            }, 0)

            const status = allocatedCapacity >= targetCapacity ? 'Fully Accommodated' : `Needs ${targetCapacity - allocatedCapacity} more seats`

            const ashramDistribution = new Map<string, number>()
            baceAllotments.forEach(allot => {
                const room = rooms.find(r => r.id === allot.room_id)
                if (!room) return
                const seats = allot.seats_allotted || room.capacity_seats
                ashramDistribution.set(room.ashram_id, (ashramDistribution.get(room.ashram_id) || 0) + seats)
            })

            const locationsList = Array.from(ashramDistribution.entries()).map(([ashramId, seats]) => {
                const ashram = ashrams.find(a => a.id === ashramId)
                return `${ashram?.name || 'Unknown'} (${seats} seats)`
            }).join(', ')

            baceSheet.addRow({
                name: bace.name,
                target: targetCapacity,
                allocated: allocatedCapacity,
                status: status,
                locations: locationsList || 'Not Assigned'
            })
        })
        baceSheet.getRow(1).font = { bold: true }

        // Save
        const buffer = await workbook.xlsx.writeBuffer()
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
        saveAs(blob, `Occupancy_Reports_${new Date().toISOString().split('T')[0]}.xlsx`)
    }

    if (loading) return <div className="p-8 text-gray-500 flex justify-center items-center h-full">Loading Reports...</div>

    return (
        <div className="p-4 md:p-6 h-full flex flex-col gap-6">

            {/* Header & Tabs */}
            <div className="bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                        <PieChart className="w-6 h-6 text-indigo-600" /> Occupancy Reports
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">Detailed breakdown of allocations across ashrams and BACES.</p>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
                    <div className="flex bg-gray-100/80 p-1.5 rounded-xl border border-gray-200 w-full sm:w-auto">
                        <button
                            onClick={() => setActiveTab('ashram')}
                            className={`flex-1 sm:flex-none px-6 py-2.5 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 ${activeTab === 'ashram' ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-black/5' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            <Building className="w-4 h-4" /> By Ashram
                        </button>
                        <button
                            onClick={() => setActiveTab('bace')}
                            className={`flex-1 sm:flex-none px-6 py-2.5 rounded-lg text-sm font-bold transition-all flex items-center justify-center gap-2 ${activeTab === 'bace' ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-black/5' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                            <Users className="w-4 h-4" /> By BACE
                        </button>
                    </div>
                    <button
                        onClick={handleExport}
                        className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-xl font-bold transition-all shadow-md flex justify-center items-center active:scale-95 text-sm"
                    >
                        <Download className="w-4 h-4 mr-2" /> Export
                    </button>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto">
                {activeTab === 'ashram' ? (
                    <ByAshramView ashrams={ashrams} baces={baces} rooms={rooms} allotments={allotments} getOccupiedSeats={getOccupiedSeats} />
                ) : (
                    <ByBaceView baces={baces} ashrams={ashrams} rooms={rooms} allotments={allotments} />
                )}
            </div>

        </div>
    )
}

// --- TAB 1: BY ASHRAM ---
function ByAshramView({ ashrams, baces, rooms, allotments, getOccupiedSeats }: any) {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 pb-20">
            {ashrams.map(ashram => {
                // 1. Find rooms in this ashram
                const ashramRooms = rooms.filter(r => r.ashram_id === ashram.id)
                const totalAshramCapacity = ashramRooms.reduce((sum, r) => sum + r.capacity_seats, 0)

                // 2. Find allotments in these rooms
                const ashramRoomIds = ashramRooms.map(r => r.id)
                const ashramAllotments = allotments.filter(a => ashramRoomIds.includes(a.room_id))

                // Calculate used capacity
                const totalOccupied = ashramRoomIds.reduce((sum, roomId) => sum + getOccupiedSeats(roomId), 0)
                const usagePercentage = totalAshramCapacity ? Math.round((totalOccupied / totalAshramCapacity) * 100) : 0

                // 3. Group allotments by BACE
                const bacesInAshram = new Map<string, { totalSeats: number, rooms: Set<string> }>()

                ashramAllotments.forEach(allot => {
                    if (!bacesInAshram.has(allot.bace_id)) {
                        bacesInAshram.set(allot.bace_id, { totalSeats: 0, rooms: new Set() })
                    }
                    const data = bacesInAshram.get(allot.bace_id)!

                    const r = rooms.find(rm => rm.id === allot.room_id)
                    data.totalSeats += (allot.seats_allotted || (r?.capacity_seats || 0))
                    data.rooms.add(allot.room_id)
                })

                if (ashramRooms.length === 0) return null

                return (
                    <div key={ashram.id} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                        {/* Header */}
                        <div className="p-5 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex justify-between items-start">
                            <div>
                                <h3 className="text-lg font-black text-indigo-950 flex items-center gap-2">
                                    <Building className="w-5 h-5 text-indigo-400" /> {ashram.name}
                                </h3>
                                <p className="text-xs text-gray-500 font-medium mt-1 uppercase tracking-widest">{ashramRooms.length} Rooms Total</p>
                            </div>
                            <div className="text-right">
                                <div className={`text-xl font-black ${usagePercentage === 100 ? 'text-green-600' : 'text-indigo-600'}`}>
                                    {totalOccupied} <span className="text-sm font-semibold text-gray-400">/ {totalAshramCapacity}</span>
                                </div>
                                <div className="text-[10px] text-gray-400 uppercase font-bold tracking-widest mt-0.5">Seats Filled</div>
                            </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full h-1.5 bg-gray-100">
                            <div
                                className={`h-full transition-all duration-500 ${usagePercentage === 100 ? 'bg-green-500' : 'bg-indigo-500'}`}
                                style={{ width: `${usagePercentage}%` }}
                            />
                        </div>

                        {/* BACES List */}
                        <div className="flex-1 p-5 bg-gray-50/30">
                            {bacesInAshram.size === 0 ? (
                                <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                                    <AlertCircle className="w-8 h-8 mb-2 opacity-20" />
                                    <p className="text-xs uppercase tracking-widest font-bold opacity-60">No BACES Assigned Yet</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-4">Resident BACES</h4>
                                    {Array.from(bacesInAshram.entries()).map(([baceId, data]) => {
                                        const bace = baces.find(b => b.id === baceId)
                                        return (
                                            <div key={baceId} className="flex justify-between items-center p-3 bg-white rounded-xl border border-gray-100 shadow-sm">
                                                <div className="min-w-0 pr-3">
                                                    <p className="text-xs font-black text-gray-800 truncate">{bace?.name || 'Unknown BACE'}</p>
                                                    <p className="text-[10px] text-gray-500 mt-0.5 flex items-center gap-1 font-medium">
                                                        <Building className="w-3 h-3" /> Occupying {data.rooms.size} {data.rooms.size === 1 ? 'Room' : 'Rooms'}
                                                    </p>
                                                </div>
                                                <div className="shrink-0 bg-indigo-50 text-indigo-700 font-black text-sm px-3 py-1.5 rounded-lg border border-indigo-100/50 text-center min-w-[50px]">
                                                    {data.totalSeats}
                                                    <div className="text-[8px] uppercase tracking-widest opacity-60">Seats</div>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

// --- TAB 2: BY BACE ---
function ByBaceView({ baces, ashrams, rooms, allotments }: any) {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 pb-20">
            {baces.filter((b: any) => b.name !== 'SUM OF CONGREGATION' && !b.name.includes('---')).map((bace: any) => {

                // Target vs Allocated
                const targetCapacity = bace.congregation + bace.youth_matajis + bace.youth_prabhujis
                if (targetCapacity === 0) return null // Hide empty baces

                const baceAllotments = allotments.filter((a: any) => a.bace_id === bace.id)
                const allocatedCapacity = baceAllotments.reduce((sum: number, a: any) => {
                    const r = rooms.find((rm: any) => rm.id === a.room_id)
                    return sum + (a.seats_allotted || (r?.capacity_seats || 0))
                }, 0)

                const isFulfilled = allocatedCapacity >= targetCapacity

                // Group by Ashram
                const ashramDistribution = new Map<string, { totalSeats: number, rooms: Set<string> }>()

                baceAllotments.forEach((allot: any) => {
                    const room = rooms.find((r: any) => r.id === allot.room_id)
                    if (!room) return

                    if (!ashramDistribution.has(room.ashram_id)) {
                        ashramDistribution.set(room.ashram_id, { totalSeats: 0, rooms: new Set() })
                    }

                    const data = ashramDistribution.get(room.ashram_id)!
                    data.totalSeats += (allot.seats_allotted || room.capacity_seats)
                    data.rooms.add(room.id)
                })

                return (
                    <div key={bace.id} className={`bg-white rounded-2xl shadow-sm border overflow-hidden flex flex-col ${isFulfilled ? 'border-green-200' : 'border-amber-200'}`}>
                        {/* Header */}
                        <div className={`p-5 flex justify-between items-start border-b ${isFulfilled ? 'bg-green-50/50 border-green-100' : 'bg-amber-50/50 border-amber-100'}`}>
                            <div className="min-w-0 pr-4">
                                <h3 className="text-sm font-black text-gray-900 truncate flex items-center gap-2">
                                    <Users className={`w-4 h-4 ${isFulfilled ? 'text-green-500' : 'text-amber-500'}`} /> {bace.name}
                                </h3>
                                <p className="text-[10px] text-gray-500 font-bold mt-1 uppercase tracking-widest">Target: {targetCapacity} Devotees</p>
                            </div>
                            <div className="shrink-0 text-right">
                                <div className={`text-xl font-black ${isFulfilled ? 'text-green-600' : 'text-amber-600'}`}>
                                    {allocatedCapacity} <span className="text-sm font-semibold opacity-50">/ {targetCapacity}</span>
                                </div>
                            </div>
                        </div>

                        {/* Warning/Success Banner */}
                        <div className={`px-4 py-2 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5 border-b ${isFulfilled ? 'bg-green-100/50 text-green-700 border-green-100' : 'bg-amber-100/50 text-amber-700 border-amber-100'}`}>
                            {isFulfilled ? (
                                <><CheckCircle className="w-3.5 h-3.5" /> Fully Accommodated</>
                            ) : (
                                <><AlertCircle className="w-3.5 h-3.5" /> Needs {targetCapacity - allocatedCapacity} more seats</>
                            )}
                        </div>

                        {/* Ashrams List */}
                        <div className="flex-1 p-5 bg-gray-50/30">
                            {ashramDistribution.size === 0 ? (
                                <div className="flex flex-col items-center justify-center py-6 text-gray-400">
                                    <Building className="w-8 h-8 mb-2 opacity-20" />
                                    <p className="text-[10px] uppercase tracking-widest font-bold opacity-60">Not Assigned Anywhere</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-4">Location Breakdown</h4>
                                    {Array.from(ashramDistribution.entries()).map(([ashramId, data]) => {
                                        const ashram = ashrams.find((a: any) => a.id === ashramId)
                                        return (
                                            <div key={ashramId} className="flex justify-between items-center p-3 bg-white rounded-xl border border-gray-100 shadow-sm relative overflow-hidden group">
                                                <div className="absolute left-0 top-0 bottom-0 w-1 bg-indigo-200 group-hover:bg-indigo-400 transition-colors" />
                                                <div className="min-w-0 pr-3 pl-2">
                                                    <p className="text-xs font-black text-gray-800 truncate">{ashram?.name || 'Unknown Ashram'}</p>
                                                    <p className="text-[10px] text-gray-500 mt-0.5 font-medium flex items-center gap-1">
                                                        <ListIcon className="w-3 h-3" /> In {data.rooms.size} {data.rooms.size === 1 ? 'Room' : 'Rooms'}
                                                    </p>
                                                </div>
                                                <div className="shrink-0 text-right flex items-center gap-2">
                                                    <div className="bg-gray-50 text-gray-700 font-black text-sm px-2.5 py-1 rounded-lg border border-gray-200">
                                                        {data.totalSeats} <span className="text-[9px] uppercase tracking-widest opacity-60 font-bold">Seats</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )
            })}
        </div>
    )
}

function ListIcon(props: any) {
    return (
        <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
    )
}

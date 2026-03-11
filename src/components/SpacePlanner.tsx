import { useState, useEffect } from 'react'
import { supabase } from '../supabaseClient'
import { Building2, CheckCircle } from 'lucide-react'

export default function SpacePlanner() {
    const [loading, setLoading] = useState(true)
    const [dataState, setDataState] = useState({
        ashrams: [] as any[],
        rooms: [] as any[],
        allotments: [] as any[]
    })

    const [spaceSortBy, setSpaceSortBy] = useState<'ashram' | 'left_desc' | 'size_desc'>('left_desc')
    const [spaceFilterAshram, setSpaceFilterAshram] = useState<string>('all')

    useEffect(() => {
        fetchData()
    }, [])

    async function fetchData() {
        setLoading(true)
        const [ashramsRes, roomsRes, allotRes] = await Promise.all([
            supabase.from('ashrams').select('*'),
            supabase.from('rooms').select('*'),
            supabase.from('allotments').select('*')
        ])

        setDataState({
            ashrams: ashramsRes.data || [],
            rooms: roomsRes.data || [],
            allotments: allotRes.data || []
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

    const getVacantRooms = () => {
        let rooms = dataState.rooms.filter(r => getOccupiedSeats(r.id) < r.capacity_seats)

        // Filter
        if (spaceFilterAshram !== 'all') {
            rooms = rooms.filter(r => r.ashram_id === spaceFilterAshram)
        }

        // Sort
        rooms.sort((a, b) => {
            if (spaceSortBy === 'left_desc') {
                const leftA = a.capacity_seats - getOccupiedSeats(a.id)
                const leftB = b.capacity_seats - getOccupiedSeats(b.id)
                return leftB - leftA
            } else if (spaceSortBy === 'size_desc') {
                return b.capacity_seats - a.capacity_seats
            } else if (spaceSortBy === 'ashram') {
                const ashramA = dataState.ashrams.find(ash => ash.id === a.ashram_id)?.name || ''
                const ashramB = dataState.ashrams.find(ash => ash.id === b.ashram_id)?.name || ''
                return ashramA.localeCompare(ashramB)
            }
            return 0
        })

        return rooms
    }

    if (loading) return <div className="p-8 text-gray-500 flex justify-center items-center h-full">Loading Space Planner...</div>

    return (
        <div className="p-4 md:p-6 h-full flex flex-col gap-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-gray-200 gap-4">
                <div>
                    <h1 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
                        <Building2 className="w-6 h-6 text-indigo-600" /> Space Planner
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">Track available beds across all ashram houses.</p>
                </div>
                <div className="bg-indigo-50 px-4 py-2 rounded-xl text-indigo-700 font-black text-sm border border-indigo-100 shadow-sm flex items-center gap-2 w-full md:w-auto justify-center">
                    <span>{getVacantRooms().length} Rooms</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-300"></span>
                    <span className="text-green-600">
                        {getVacantRooms().reduce((sum, r) => sum + (r.capacity_seats - getOccupiedSeats(r.id)), 0)} Beds Empty
                    </span>
                </div>
            </div>

            <div className="bg-white p-5 md:p-6 rounded-2xl shadow-sm border border-gray-200 flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Filter by Ashram</label>
                    <select
                        className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold cursor-pointer appearance-none shadow-sm transition-all"
                        value={spaceFilterAshram}
                        onChange={(e) => setSpaceFilterAshram(e.target.value)}
                    >
                        <option value="all">Check All Ashrams</option>
                        {dataState.ashrams.map(a => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                    </select>
                </div>
                <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Sort Order</label>
                    <select
                        className="w-full bg-gray-50 border border-gray-200 text-gray-700 text-sm rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-indigo-500 font-semibold cursor-pointer appearance-none shadow-sm transition-all"
                        value={spaceSortBy}
                        onChange={(e) => setSpaceSortBy(e.target.value as any)}
                    >
                        <option value="left_desc">Highest Vacancy First</option>
                        <option value="size_desc">Largest Rooms First</option>
                        <option value="ashram">Alphabetically by Ashram</option>
                    </select>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-gray-50/50 rounded-2xl border border-gray-200 p-4 md:p-6 shadow-inner">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {getVacantRooms().length === 0 ? (
                        <div className="w-full col-span-full py-16 flex flex-col items-center justify-center text-gray-400">
                            <CheckCircle className="w-16 h-16 mb-4 opacity-20" />
                            <p className="text-base font-bold uppercase tracking-widest text-gray-400 text-center px-4">All filtered spaces are fully utilized</p>
                        </div>
                    ) : (
                        getVacantRooms().map(room => {
                            const ashram = dataState.ashrams.find(a => a.id === room.ashram_id)
                            const left = room.capacity_seats - getOccupiedSeats(room.id)
                            return (
                                <div
                                    key={room.id}
                                    className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm flex flex-col gap-3 hover:border-indigo-300 hover:shadow-md transition-all group"
                                >
                                    <div className="flex justify-between items-start">
                                        <div className="flex flex-col">
                                            <span className="text-indigo-600 text-xs uppercase font-black tracking-wider">{ashram?.name}</span>
                                            <span className="text-sm font-semibold text-gray-700 mt-1">Room Capacity: {room.capacity_seats}</span>
                                        </div>
                                        <div className="bg-green-50 text-green-700 px-3 py-1.5 rounded-lg border border-green-100 flex flex-col items-center min-w-[60px]">
                                            <span className="text-xl font-black leading-none">{left}</span>
                                            <span className="text-[9px] uppercase font-black tracking-widest opacity-80 mt-1">Left</span>
                                        </div>
                                    </div>
                                    <div className="w-full bg-gray-100 rounded-full h-1.5 mt-2 overflow-hidden">
                                        <div
                                            className="bg-indigo-500 h-1.5 rounded-full transition-all duration-500"
                                            style={{ width: `${(getOccupiedSeats(room.id) / room.capacity_seats) * 100}%` }}
                                        />
                                    </div>
                                    <p className="text-[10px] text-gray-400 uppercase font-black tracking-widest text-right mt-1">
                                        {getOccupiedSeats(room.id)} Occupied
                                    </p>
                                </div>
                            )
                        })
                    )}
                </div>
            </div>
        </div>
    )
}

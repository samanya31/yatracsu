import { useState, useEffect } from 'react'
import { supabase } from '../supabaseClient'
import { ClipboardList, ArrowRight, Check, Lock, Building } from 'lucide-react'

export default function AllotmentEngine() {
    const [baces, setBaces] = useState<any[]>([])
    const [ashrams, setAshrams] = useState<any[]>([])
    const [rooms, setRooms] = useState<any[]>([])
    const [allotments, setAllotments] = useState<any[]>([])

    const [selectedBaceId, setSelectedBaceId] = useState<string>('')
    const [selectedAshramId, setSelectedAshramId] = useState<string>('')
    const [draftSelection, setDraftSelection] = useState<string[]>([])
    const [allocationType, setAllocationType] = useState<'Congregation+Matajis' | 'Youth Prabhujis'>('Congregation+Matajis')

    useEffect(() => {
        fetchData()
    }, [])

    async function fetchData() {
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
    }

    const selectedBace = baces.find(b => b.id === selectedBaceId)

    // Rule: Dynamic Target based on allocationType
    const peopleToAllocate = selectedBace
        ? (allocationType === 'Congregation+Matajis'
            ? (selectedBace.congregation + selectedBace.youth_matajis)
            : selectedBace.youth_prabhujis)
        : 0

    // Filter rooms for the currently selected Ashram
    const currentAshramRooms = rooms.filter(r => r.ashram_id === selectedAshramId)

    // Calculate capacity of currently selected rooms during draft
    const draftCapacity = draftSelection.reduce((total, roomId) => {
        const room = rooms.find(r => r.id === roomId)
        return total + (room?.capacity_seats || 0)
    }, 0)

    // Seats Left calculation: Capacity of ALL their allotted rooms (draft + existing for SPECIFIC type) - people
    const existingTypeAllotments = allotments.filter(a => a.bace_id === selectedBaceId && a.allotment_type === allocationType)
    const existingAllotmentRoomIds = existingTypeAllotments.map(a => a.room_id)

    const existingCapacity = existingAllotmentRoomIds.reduce((total, roomId) => {
        const room = rooms.find(r => r.id === roomId)
        return total + (room?.capacity_seats || 0)
    }, 0)

    const totalAllocatedCapacity = draftCapacity + existingCapacity
    const seatsLeft = totalAllocatedCapacity - peopleToAllocate
    const isFulfilled = totalAllocatedCapacity >= peopleToAllocate

    function toggleRoom(roomId: string) {
        if (draftSelection.includes(roomId)) {
            setDraftSelection(draftSelection.filter(id => id !== roomId))
        } else {
            setDraftSelection([...draftSelection, roomId])
        }
    }

    async function handleAssign() {
        if (draftSelection.length === 0) return

        const newAllotments = draftSelection.map(roomId => ({
            bace_id: selectedBaceId,
            room_id: roomId,
            allotment_type: allocationType
        }))

        const { data, error } = await supabase.from('allotments').insert(newAllotments).select()
        if (error) {
            console.error('Error allocating rooms:', error)
            alert('Error allocating rooms. Someone might have taken this room already.')
        } else if (data) {
            setAllotments([...allotments, ...data])
            setDraftSelection([]) // Clear draft
        }
    }

    async function handleRemoveAllotment(roomId: string) {
        if (!confirm('Remove this room allotment?')) return
        const { error } = await supabase.from('allotments').delete().eq('room_id', roomId)
        if (error) {
            console.error('Error removing allotment:', error)
            alert('Failed to remove allotment')
        } else {
            setAllotments(allotments.filter(a => a.room_id !== roomId))
        }
    }

    return (
        <div className="p-4 md:p-6 min-h-full flex flex-col gap-6">
            <div className="flex flex-col lg:flex-row gap-6">

                {/* Left Column: Select BACE */}
                <div className="w-full lg:w-1/3 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col shrink-0 max-h-[400px] lg:max-h-none">
                    <div className="p-4 md:p-5 border-b border-gray-200 bg-gray-50/50">
                        <h2 className="text-lg font-bold text-gray-800 flex items-center">
                            <ClipboardList className="w-5 h-5 mr-2" /> 1. Select BACE
                        </h2>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                        {baces.length === 0 && <p className="text-sm text-gray-500 text-center py-4">No BACES available.</p>}
                        {baces.map(bace => {
                            // Show quick allocation status on the card
                            const baceAllotments = allotments.filter(a => a.bace_id === bace.id)
                            const allocatedCap = baceAllotments.reduce((sum, a) => {
                                const r = rooms.find(rm => rm.id === a.room_id)
                                return sum + (r?.capacity_seats || 0)
                            }, 0)
                            const needed = bace.congregation + bace.youth_matajis
                            const isFullyAllocated = needed > 0 && allocatedCap >= needed

                            return (
                                <div
                                    key={bace.id}
                                    onClick={() => { setSelectedBaceId(bace.id); setDraftSelection([]); }}
                                    className={`p-3 rounded-xl cursor-pointer transition-all border ${selectedBaceId === bace.id
                                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900 shadow-sm ring-1 ring-indigo-200'
                                        : 'hover:bg-gray-50 border-gray-100'
                                        }`}
                                >
                                    <div className="font-bold flex justify-between items-center text-sm md:text-base">
                                        {bace.name}
                                        {isFullyAllocated && <Check className="w-4 h-4 text-green-500" />}
                                    </div>
                                    <div className="text-xs mt-1 text-gray-500 font-medium">
                                        Target: {needed} Devotees
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Middle/Right: The Allocation interface */}
                <div className="w-full lg:w-2/3 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col relative min-h-[500px]">
                    {!selectedBace ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8 text-center">
                            <ArrowRight className="w-16 h-16 mb-4 opacity-10" />
                            <p className="text-lg font-bold text-gray-400">Select a BACE from the left to start</p>
                            <p className="text-sm opacity-60 mt-1">Manage allotments for congregation and youth</p>
                        </div>
                    ) : (
                        <>
                            {/* Allocation Mode Toggle */}
                            <div className="bg-gray-100/50 p-2 flex gap-2 border-b border-gray-200">
                                <button
                                    onClick={() => { setAllocationType('Congregation+Matajis'); setDraftSelection([]); }}
                                    className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all ${allocationType === 'Congregation+Matajis' ? 'bg-white text-indigo-700 shadow-md ring-1 ring-black/5' : 'text-gray-500 hover:bg-gray-200'}`}
                                >
                                    Congregation + Matajis
                                </button>
                                <button
                                    onClick={() => { setAllocationType('Youth Prabhujis'); setDraftSelection([]); }}
                                    className={`flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all ${allocationType === 'Youth Prabhujis' ? 'bg-white text-indigo-700 shadow-md ring-1 ring-black/5' : 'text-gray-500 hover:bg-gray-200'}`}
                                >
                                    Youth Prabhujis
                                </button>
                            </div>

                            {/* Allocation Summary Bar (Redesigned) */}
                            <div className={`p-5 md:p-6 border-b border-gray-200 relative overflow-hidden ${allocationType === 'Youth Prabhujis' ? 'bg-gradient-to-br from-amber-600 to-amber-700' : 'bg-gradient-to-br from-indigo-600 to-indigo-700'}`}>
                                <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-white">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-[10px] uppercase font-black tracking-widest opacity-80">Current BACE Selection</span>
                                        </div>
                                        <h3 className="text-xl md:text-2xl font-black">{selectedBace.name}</h3>
                                        <p className="text-sm opacity-90 mt-1 font-medium">
                                            Target: <span className="underline decoration-2 underline-offset-4">{peopleToAllocate} Devotees</span>
                                        </p>
                                    </div>

                                    <div className="w-full sm:w-auto flex flex-col items-end gap-2">
                                        <div className="flex justify-between w-full sm:w-48 mb-1">
                                            <span className="text-[10px] uppercase font-black tracking-widest opacity-80">Allocation Progress</span>
                                            <span className="text-[10px] uppercase font-black tracking-widest opacity-80 font-mono">
                                                {totalAllocatedCapacity} / {peopleToAllocate}
                                            </span>
                                        </div>
                                        {/* Progressive bar */}
                                        <div className="w-full sm:w-48 h-3 bg-black/20 rounded-full overflow-hidden border border-white/10 shadow-inner">
                                            <div
                                                className={`h-full transition-all duration-700 rounded-full ${isFulfilled ? 'bg-green-400' : 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.5)]'}`}
                                                style={{ width: `${Math.min((totalAllocatedCapacity / (peopleToAllocate || 1)) * 100, 100)}%` }}
                                            />
                                        </div>
                                        <div className="text-right w-full">
                                            {isFulfilled ? (
                                                <div className="flex items-center justify-end text-green-300 font-black text-[10px] uppercase tracking-tighter">
                                                    <Check className="w-3.5 h-3.5 mr-1" /> Capacity Fulfilled
                                                </div>
                                            ) : (
                                                <div className="text-[10px] font-bold text-white/90 uppercase tracking-tighter">
                                                    {peopleToAllocate - totalAllocatedCapacity} more seats required
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Decorative elements */}
                                <div className="absolute top-0 right-0 -translate-y-1/2 translate-x-1/2 w-32 h-32 bg-white/5 rounded-full blur-2xl" />
                            </div>

                            {/* Ashram Filter */}
                            <div className="p-4 bg-gray-50/50 border-b border-gray-200 flex flex-col sm:flex-row items-center gap-3">
                                <span className="font-bold text-xs uppercase text-gray-400 tracking-widest flex items-center shrink-0">
                                    <Building className="w-3.5 h-3.5 mr-2" /> View Ashram:
                                </span>
                                <div className="relative w-full">
                                    <select
                                        className="w-full appearance-none bg-white px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700 outline-none shadow-sm cursor-pointer pr-10"
                                        value={selectedAshramId}
                                        onChange={(e) => setSelectedAshramId(e.target.value)}
                                    >
                                        <option value="">-- Select Ashram House --</option>
                                        {ashrams.map(a => (
                                            <option key={a.id} value={a.id}>{a.name}</option>
                                        ))}
                                    </select>
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                        <ArrowRight className="w-4 h-4 rotate-90" />
                                    </div>
                                </div>
                            </div>

                            {/* Room Grid */}
                            <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-gray-50/30">
                                {!selectedAshramId ? (
                                    <div className="h-full flex flex-col items-center justify-center text-gray-400 py-12 px-6 text-center">
                                        <div className="w-20 h-20 bg-white rounded-3xl flex items-center justify-center shadow-xl mb-6 ring-1 ring-black/5">
                                            <Building className="w-10 h-10 opacity-20" />
                                        </div>
                                        <h4 className="text-lg font-black text-gray-700">Explore Room Inventory</h4>
                                        <p className="text-sm opacity-60 mt-2 max-w-[250px]">Select an ashram from the dropdown above to view and assign available rooms.</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5">
                                        {currentAshramRooms.map(room => {
                                            // Check if room is taken
                                            const existingAllotment = allotments.find(a => a.room_id === room.id)
                                            const isTaken = !!existingAllotment
                                            const takenByMe = existingAllotment && existingAllotment.bace_id === selectedBaceId && existingAllotment.allotment_type === allocationType
                                            const takenByOther = existingAllotment && !takenByMe

                                            const isDrafted = draftSelection.includes(room.id)

                                            let styling = "border-gray-200 bg-white hover:border-indigo-400 cursor-pointer text-gray-800 hover:shadow-lg hover:scale-[1.02]"
                                            if (takenByOther) styling = "border-gray-200 bg-gray-100 opacity-60 cursor-not-allowed text-gray-400"
                                            if (takenByMe) styling = "border-green-300 bg-green-50/50 cursor-default text-green-900 shadow-md ring-1 ring-green-100"
                                            if (isDrafted) styling = "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500 cursor-pointer text-indigo-900 shadow-indigo-100 shadow-lg scale-[1.02]"

                                            return (
                                                <div
                                                    key={room.id}
                                                    className={`p-4 md:p-5 rounded-3xl border transition-all duration-300 transform ${styling}`}
                                                    onClick={() => {
                                                        if (!isTaken) toggleRoom(room.id)
                                                    }}
                                                >
                                                    <div className="flex justify-between items-start mb-3">
                                                        <div className="flex flex-col">
                                                            <span className="text-2xl md:text-3xl font-black leading-tight">{room.capacity_seats}</span>
                                                            <span className="text-[10px] md:text-[11px] font-black uppercase tracking-widest opacity-50">Seats</span>
                                                        </div>
                                                        {takenByOther && <Lock className="w-5 h-5 opacity-40" />}
                                                        {takenByMe && (
                                                            <div className="bg-green-600 text-white p-1 rounded-full shadow-lg">
                                                                <Check className="w-4 h-4" />
                                                            </div>
                                                        )}
                                                        {isDrafted && (
                                                            <div className="bg-indigo-600 text-white p-1 rounded-full shadow-lg animate-bounce">
                                                                <ArrowRight className="w-4 h-4 rotate-90" />
                                                            </div>
                                                        )}
                                                    </div>

                                                    {room.details && <p className="text-xs mt-1 truncate opacity-70 font-medium italic mb-2">"{room.details}"</p>}

                                                    {existingAllotment && (
                                                        <div className="mt-4 pt-3 border-t border-gray-100">
                                                            <div className="flex justify-between items-center gap-2">
                                                                <div className="min-w-0">
                                                                    <p className="text-[9px] uppercase font-black opacity-40 mb-0.5">Occupied By</p>
                                                                    <p className="text-xs font-black truncate text-indigo-950">
                                                                        {baces.find(b => b.id === existingAllotment.bace_id)?.name || 'BACE'}
                                                                    </p>
                                                                </div>
                                                                {takenByMe && (
                                                                    <button
                                                                        onClick={(e) => { e.stopPropagation(); handleRemoveAllotment(room.id); }}
                                                                        className="shrink-0 bg-red-50 text-red-600 px-2.5 py-1.5 rounded-xl font-black text-[9px] hover:bg-red-600 hover:text-white transition-all uppercase shadow-sm active:scale-95"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                        {currentAshramRooms.length === 0 && (
                                            <div className="col-span-full py-12 text-center text-gray-400">
                                                <Building className="w-12 h-12 mx-auto mb-4 opacity-10" />
                                                <p className="text-sm font-bold">No rooms defined in this ashram yet.</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Action Bar (Redesigned) */}
                            {draftSelection.length > 0 && (
                                <div className="p-4 md:p-6 border-t border-gray-200 bg-white/80 backdrop-blur-md flex flex-col sm:flex-row justify-between items-center gap-4 shadow-[0_-8px_30px_rgb(0,0,0,0.06)] z-20">
                                    <div className="flex items-center gap-4 text-center sm:text-left w-full sm:w-auto">
                                        <div className="hidden sm:flex w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl items-center justify-center font-black text-xl shadow-inner border border-indigo-100">
                                            {draftSelection.length}
                                        </div>
                                        <div>
                                            <p className="text-xs sm:text-sm font-black text-gray-800">Assigning {draftSelection.length} New Rooms</p>
                                            <p className="text-[11px] text-gray-500 font-bold uppercase tracking-widest">+ {draftCapacity} Seats for {selectedBace.name}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={handleAssign}
                                        className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3.5 rounded-2xl font-black shadow-xl shadow-indigo-200 transition-all active:scale-95 flex items-center justify-center gap-2 group"
                                    >
                                        Complete Assignment <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}

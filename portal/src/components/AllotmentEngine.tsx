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
        <div className="p-6 h-full flex flex-col gap-6">
            <div className="flex flex-col md:flex-row gap-6">

                {/* Left Column: Select BACE */}
                <div className="w-full md:w-1/3 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                    <div className="p-4 border-b border-gray-200 bg-gray-50">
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
                                    className={`p-3 rounded-lg cursor-pointer transition-colors border ${selectedBaceId === bace.id
                                        ? 'bg-indigo-50 border-indigo-200 text-indigo-900 shadow-sm'
                                        : 'hover:bg-gray-50 border-gray-100'
                                        }`}
                                >
                                    <div className="font-medium flex justify-between">
                                        {bace.name}
                                        {isFullyAllocated && <Check className="w-4 h-4 text-green-500" />}
                                    </div>
                                    <div className="text-sm mt-1 text-gray-500">
                                        Needs rooms for {needed} Devotees
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* Middle/Right: The Allocation interface */}
                <div className="w-full md:w-2/3 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col relative">
                    {!selectedBace ? (
                        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
                            <ArrowRight className="w-16 h-16 mb-4 opacity-20" />
                            <p className="text-lg font-medium text-gray-500">Select a BACE to begin allocation</p>
                        </div>
                    ) : (
                        <>
                            {/* Allocation Mode Toggle */}
                            <div className="bg-gray-100 p-2 flex gap-2">
                                <button
                                    onClick={() => { setAllocationType('Congregation+Matajis'); setDraftSelection([]); }}
                                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-bold transition-all ${allocationType === 'Congregation+Matajis' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:bg-gray-200'}`}
                                >
                                    Congregation + Matajis
                                </button>
                                <button
                                    onClick={() => { setAllocationType('Youth Prabhujis'); setDraftSelection([]); }}
                                    className={`flex-1 py-2 px-4 rounded-lg text-sm font-bold transition-all ${allocationType === 'Youth Prabhujis' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:bg-gray-200'}`}
                                >
                                    Youth Prabhujis
                                </button>
                            </div>

                            {/* Allocation Summary Bar */}
                            <div className={`p-5 border-b border-gray-200 text-white flex justify-between items-center shadow-inner ${allocationType === 'Youth Prabhujis' ? 'bg-amber-600' : 'bg-indigo-600'}`}>
                                <div>
                                    <h3 className="text-xl font-bold">{selectedBace.name}</h3>
                                    <p className="opacity-90">Allotting: <span className="font-bold underline">{allocationType}</span> ({peopleToAllocate} needed)</p>
                                </div>
                                <div className="text-right">
                                    <div className="text-sm opacity-90 uppercase tracking-wide font-bold mb-1 border-b border-white border-opacity-30 pb-1">Type Status</div>
                                    {isFulfilled ? (
                                        <span className="bg-white text-green-600 px-3 py-1 rounded-full text-sm font-bold flex items-center justify-center">
                                            <Check className="w-4 h-4 mr-1" /> Fulfilled
                                        </span>
                                    ) : (
                                        <span className="bg-white bg-opacity-20 text-white px-3 py-1 rounded-full text-sm font-bold">
                                            {totalAllocatedCapacity} / {peopleToAllocate} seats
                                        </span>
                                    )}
                                    <div className="text-xs mt-2 opacity-80 font-medium">Beds Left: {seatsLeft}</div>
                                </div>
                            </div>

                            {/* Ashram Filter */}
                            <div className="p-4 bg-gray-50 border-b border-gray-200 flex items-center gap-4">
                                <span className="font-medium text-gray-700 flex items-center">
                                    <Building className="w-4 h-4 mr-2" /> View Ashram:
                                </span>
                                <select
                                    className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 flex-1"
                                    value={selectedAshramId}
                                    onChange={(e) => setSelectedAshramId(e.target.value)}
                                >
                                    <option value="">-- Select an Ashram --</option>
                                    {ashrams.map(a => (
                                        <option key={a.id} value={a.id}>{a.name}</option>
                                    ))}
                                </select>
                            </div>

                            {/* Room Grid */}
                            <div className="flex-1 overflow-y-auto p-4">
                                {!selectedAshramId ? (
                                    <p className="text-center text-gray-500 py-8">Select an ashram above to see available rooms.</p>
                                ) : (
                                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                                        {currentAshramRooms.map(room => {
                                            // Check if room is taken
                                            const existingAllotment = allotments.find(a => a.room_id === room.id)
                                            const isTaken = !!existingAllotment
                                            const takenByMe = existingAllotment && existingAllotment.bace_id === selectedBaceId && existingAllotment.allotment_type === allocationType
                                            const takenByOther = existingAllotment && !takenByMe

                                            const isDrafted = draftSelection.includes(room.id)

                                            let styling = "border-gray-200 bg-white hover:border-indigo-400 cursor-pointer text-gray-800"
                                            if (takenByOther) styling = "border-gray-200 bg-gray-100 opacity-60 cursor-not-allowed text-gray-400"
                                            if (takenByMe) styling = "border-green-300 bg-green-50 cursor-default text-green-900 shadow-inner"
                                            if (isDrafted) styling = "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500 cursor-pointer text-indigo-900"

                                            return (
                                                <div
                                                    key={room.id}
                                                    className={`p-4 rounded-xl border transition-all ${styling}`}
                                                    onClick={() => {
                                                        if (!isTaken) toggleRoom(room.id)
                                                    }}
                                                >
                                                    <div className="flex justify-between items-start mb-2">
                                                        <span className="text-2xl font-bold">{room.capacity_seats}</span>
                                                        {takenByOther && <Lock className="w-5 h-5 opacity-40" />}
                                                        {takenByMe && <Check className="w-5 h-5 text-green-600" />}
                                                    </div>
                                                    <p className="text-xs font-semibold uppercase tracking-wider opacity-60">Seats</p>
                                                    {room.details && <p className="text-xs mt-1 truncate opacity-70 italic">{room.details}</p>}

                                                    {existingAllotment && (
                                                        <div className="mt-3 pt-2 border-t border-gray-200 border-opacity-30">
                                                            <div className="flex justify-between items-end text-gray-800">
                                                                <div>
                                                                    <p className="text-[10px] uppercase font-bold opacity-60">Status:</p>
                                                                    <p className="text-xs font-bold truncate max-w-[100px]">
                                                                        {baces.find(b => b.id === existingAllotment.bace_id)?.name || 'Unknown'}
                                                                    </p>
                                                                    <p className="text-[10px] opacity-70 italic">({existingAllotment.allotment_type})</p>
                                                                </div>
                                                                {takenByMe && (
                                                                    <button
                                                                        onClick={(e) => { e.stopPropagation(); handleRemoveAllotment(room.id); }}
                                                                        className="text-[10px] bg-red-100 text-red-600 px-2 py-1 rounded font-bold hover:bg-red-200 transition-colors uppercase"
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
                                            <p className="col-span-full py-4 text-center text-gray-500">No rooms defined for this ashram.</p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Action Bar */}
                            {draftSelection.length > 0 && (
                                <div className="p-4 border-t border-gray-200 bg-white flex justify-between items-center shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
                                    <div>
                                        <span className="font-bold text-gray-800">{draftSelection.length} rooms checked</span>
                                        <span className="text-gray-500 text-sm ml-2">(+ {draftCapacity} capacity)</span>
                                    </div>
                                    <button
                                        onClick={handleAssign}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded-lg font-bold shadow-md transition-all active:scale-95 flex items-center"
                                    >
                                        Confirm Assign To {selectedBace.name}
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div >
    )
}

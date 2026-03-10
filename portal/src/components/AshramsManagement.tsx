import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabaseClient'
import { Plus, Trash2, Home, Upload } from 'lucide-react'
import * as xlsx from 'xlsx'

export default function AshramsManagement() {
    const [ashrams, setAshrams] = useState<any[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [loading, setLoading] = useState(false)
    const [newAshramName, setNewAshramName] = useState('')
    const [selectedAshram, setSelectedAshram] = useState(null)
    const [rooms, setRooms] = useState([])

    // Room form state
    const [roomQuantity, setRoomQuantity] = useState<number>(1)
    const [roomSeats, setRoomSeats] = useState<number>(4)
    const [roomDetails, setRoomDetails] = useState('')

    // Edit State
    const [editingAshramId, setEditingAshramId] = useState<string | null>(null)
    const [editAshramName, setEditAshramName] = useState('')
    const [editingRoomId, setEditingRoomId] = useState<string | null>(null)
    const [editRoomForm, setEditRoomForm] = useState<any>(null)

    useEffect(() => {
        fetchAshrams()
    }, [])

    useEffect(() => {
        if (selectedAshram) {
            fetchRooms(selectedAshram.id)
        }
    }, [selectedAshram])

    async function fetchAshrams() {
        const { data, error } = await supabase.from('ashrams').select('*').order('created_at', { ascending: true })
        if (error) console.error('Error fetching ashrams:', error)
        else setAshrams(data)
    }

    async function fetchRooms(ashramId: string) {
        const { data, error } = await supabase.from('rooms').select('*').eq('ashram_id', ashramId).order('created_at', { ascending: true })
        if (error) console.error('Error fetching rooms:', error)
        else setRooms(data as any)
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

                // 1. Find unique Ashrams
                const uniqueAshramNames = [...new Set(data.map((row: any) => row['Ashram Name']).filter(Boolean))]

                if (uniqueAshramNames.length > 0) {
                    const ashramsToInsert = uniqueAshramNames
                        .filter(name => name !== 'TOTAL CAPACITY' && !(name as string).includes('---'))
                        .map(name => ({ name: name as string }))

                    if (ashramsToInsert.length === 0) throw new Error("No valid ashrams found")

                    const { data: insertedAshrams, error: ashramErr } = await supabase.from('ashrams').insert(ashramsToInsert).select()

                    if (ashramErr) throw ashramErr
                    if (!insertedAshrams) throw new Error("Insert failed")

                    // 2. Map rooms to inserted ashram IDs
                    const roomsToInsert: any[] = []
                    data.forEach((row: any) => {
                        if (!row['Ashram Name'] || row['Ashram Name'] === 'TOTAL CAPACITY' || row['Ashram Name'].includes('---')) return
                        const ashram = insertedAshrams.find(a => a.name === row['Ashram Name'])
                        if (ashram) {
                            // Extract numbers using exact Excel headers
                            const numRooms = parseInt(row['Number of Rooms']) || 1
                            const seatsPerRoom = parseInt(row['Room Type']) || 0

                            // Format details
                            const details = row['Details/Washrooms'] || ''

                            // Insert individual room entries
                            for (let i = 0; i < numRooms; i++) {
                                roomsToInsert.push({
                                    ashram_id: ashram.id,
                                    capacity_seats: seatsPerRoom,
                                    details: details
                                })
                            }
                        }
                    })

                    if (roomsToInsert.length > 0) {
                        const { error: roomErr } = await supabase.from('rooms').insert(roomsToInsert)
                        if (roomErr) throw roomErr
                    }

                    alert(`Successfully imported ${insertedAshrams.length} Ashrams and ${roomsToInsert.length} Rooms!`)
                    fetchAshrams()
                }
            } catch (err) {
                console.error("Parse error:", err)
                alert("Failed to parse the Excel file. Please ensure it matches the generated Ashrams export format.")
            }
            setLoading(false)
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
        reader.readAsBinaryString(file)
    }

    async function handleAddAshram(e: React.FormEvent) {
        e.preventDefault()
        if (!newAshramName.trim()) return

        const { data, error } = await supabase.from('ashrams').insert([{ name: newAshramName }]).select()
        if (error) {
            console.error('Error adding ashram:', error)
            alert('Error adding ashram')
        } else if (data) {
            setAshrams([...ashrams, data[0]])
            setNewAshramName('')
        }
    }

    async function handleDeleteAshram(id: string) {
        if (!confirm('Are you sure? This will delete all rooms inside this ashram too.')) return
        const { error } = await supabase.from('ashrams').delete().eq('id', id)
        if (error) console.error('Error deleting ashram:', error)
        else {
            setAshrams(ashrams.filter(a => a.id !== id))
            if ((selectedAshram as any)?.id === id) setSelectedAshram(null)
        }
    }

    async function handleAddRooms(e: React.FormEvent) {
        e.preventDefault()
        if (!selectedAshram) return

        const quantity = parseInt(roomQuantity as any) || 1
        const seats = parseInt(roomSeats as any) || 0

        const newRooms = Array.from({ length: quantity }).map(() => ({
            ashram_id: (selectedAshram as any).id,
            capacity_seats: seats,
            details: roomDetails.trim()
        }))

        const { data, error } = await supabase.from('rooms').insert(newRooms).select()
        if (error) {
            console.error('Error adding rooms:', error)
            alert('Error adding rooms')
        } else if (data) {
            setRooms([...rooms, ...data] as any)
            setRoomQuantity(1)
            setRoomSeats(4)
            setRoomDetails('')
        }
    }

    async function handleDeleteRoom(id: string) {
        const { error } = await supabase.from('rooms').delete().eq('id', id)
        if (error) console.error('Error deleting room:', error)
        else setRooms(rooms.filter((r: any) => r.id !== id))
    }

    // Ashram Edits
    function handleEditAshram(ashram: any) {
        setEditingAshramId(ashram.id)
        setEditAshramName(ashram.name)
    }

    async function handleUpdateAshram() {
        if (!editAshramName.trim()) return
        const { error } = await supabase.from('ashrams').update({ name: editAshramName }).eq('id', editingAshramId)
        if (error) {
            console.error('Error updating ashram:', error)
            alert('Failed to update ashram')
        } else {
            setAshrams(ashrams.map(a => a.id === editingAshramId ? { ...a, name: editAshramName } : a))
            if ((selectedAshram as any)?.id === editingAshramId) {
                setSelectedAshram({ ...selectedAshram as any, name: editAshramName })
            }
            setEditingAshramId(null)
        }
    }

    // Room Edits
    function handleEditRoom(room: any) {
        setEditingRoomId(room.id)
        setEditRoomForm({ ...room })
    }

    async function handleUpdateRoom() {
        const { error } = await supabase.from('rooms').update({
            capacity_seats: parseInt(editRoomForm.capacity_seats) || 0,
            details: editRoomForm.details.trim()
        }).eq('id', editingRoomId)

        if (error) {
            console.error('Error updating room:', error)
            alert('Failed to update room')
        } else {
            setRooms(rooms.map((r: any) => r.id === editingRoomId ? editRoomForm : r))
            setEditingRoomId(null)
            setEditRoomForm(null)
        }
    }

    // Helper to group rooms by seats/details for easier viewing
    const groupedRooms = rooms.reduce((acc, room) => {
        const key = `${room.capacity_seats}_${room.details}`
        if (!acc[key]) acc[key] = { capacity: room.capacity_seats, details: room.details, count: 0, ids: [] }
        acc[key].count += 1
        acc[key].ids.push(room.id)
        return acc
    }, {})

    return (
        <div className="p-6 h-full flex flex-col md:flex-row gap-6">
            {/* Left Col: Ashrams */}
            <div className="w-full md:w-1/3 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-bold text-gray-800 flex items-center">
                            <Home className="w-5 h-5 mr-2" /> Ashrams
                        </h2>
                    </div>
                    <div>
                        <input
                            type="file"
                            accept=".xlsx,.xls"
                            className="hidden"
                            ref={fileInputRef}
                            onChange={handleFileUpload}
                        />
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            disabled={loading}
                            title="Import Ashrams.xlsx"
                            className={`bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 p-2 rounded-lg transition-all shadow-sm flex items-center ${loading ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
                        >
                            <Upload className="w-5 h-5 text-gray-500" />
                        </button>
                    </div>
                </div>
                <div className="p-4 border-b border-gray-200">
                    <form onSubmit={handleAddAshram} className="flex gap-2">
                        <input
                            type="text"
                            value={newAshramName}
                            onChange={(e) => setNewAshramName(e.target.value)}
                            placeholder="e.g. Govindam"
                            className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-lg transition-colors">
                            <Plus className="w-5 h-5" />
                        </button>
                    </form>
                </div>
                <div className="flex-1 overflow-y-auto p-4">
                    <div className="space-y-2">
                        {ashrams.map(ashram => (
                            <div
                                key={ashram.id}
                                onClick={() => {
                                    if (editingAshramId !== ashram.id) setSelectedAshram(ashram)
                                }}
                                className={`flex justify-between items-center p-3 rounded-lg cursor-pointer transition-colors border ${selectedAshram?.id === ashram.id
                                    ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                                    : 'bg-white border-gray-100 hover:bg-gray-50'
                                    }`}
                            >
                                {editingAshramId === ashram.id ? (
                                    <div className="flex flex-1 gap-2" onClick={e => e.stopPropagation()}>
                                        <input
                                            type="text"
                                            value={editAshramName}
                                            onChange={e => setEditAshramName(e.target.value)}
                                            className="flex-1 px-2 py-1 border border-indigo-300 rounded text-sm focus:ring-2 focus:ring-indigo-500"
                                            autoFocus
                                        />
                                        <button onClick={handleUpdateAshram} className="text-green-600 font-bold text-xs uppercase hover:underline">Save</button>
                                        <button onClick={() => setEditingAshramId(null)} className="text-gray-400 font-bold text-xs uppercase hover:underline">X</button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="font-medium">{ashram.name}</div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleEditAshram(ashram) }}
                                                className="text-gray-400 hover:text-indigo-600 transition-colors p-1"
                                                title="Edit Name"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleDeleteAshram(ashram.id) }}
                                                className="text-gray-400 hover:text-red-500 transition-colors p-1"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ))}
                        {ashrams.length === 0 && <p className="text-gray-500 text-sm text-center py-4">No ashrams added yet.</p>}
                    </div>
                </div>
            </div>

            {/* Right Col: Rooms within Ashram */}
            <div className="w-full md:w-2/3 bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                {selectedAshram ? (
                    <>
                        <div className="p-4 border-b border-gray-200 bg-gray-50">
                            <h2 className="text-lg font-bold text-gray-800">
                                Rooms in {selectedAshram.name}
                            </h2>
                        </div>

                        <div className="p-4 border-b border-gray-200 bg-white">
                            <h3 className="text-sm font-semibold text-gray-600 mb-3 uppercase tracking-wide">Add New Rooms</h3>
                            <form onSubmit={handleAddRooms} className="flex flex-wrap gap-4 items-end">
                                <div>
                                    <label className="block text-sm text-gray-600 mb-1">Quantity</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={roomQuantity}
                                        onChange={e => setRoomQuantity(parseInt(e.target.value) || 1)}
                                        className="w-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm text-gray-600 mb-1">Seats/Capacity</label>
                                    <input
                                        type="number"
                                        min="1"
                                        value={roomSeats}
                                        onChange={e => setRoomSeats(parseInt(e.target.value) || 0)}
                                        className="w-24 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div className="flex-1 min-w-[200px]">
                                    <label className="block text-sm text-gray-600 mb-1">Details (Optional)</label>
                                    <input type="text" placeholder="e.g. Without attached washroom" value={roomDetails} onChange={e => setRoomDetails(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                </div>
                                <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center font-medium">
                                    <Plus className="w-4 h-4 mr-2" /> Add Rooms
                                </button>
                            </form>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 bg-gray-50">
                            <h3 className="text-sm font-semibold text-gray-600 mb-3 uppercase tracking-wide">Current Inventory</h3>
                            {rooms.length === 0 ? (
                                <p className="text-gray-500 text-sm py-4">No rooms defined for {(selectedAshram as any).name}. Add some above!</p>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {Object.values(groupedRooms).map((group: any, idx) => {
                                        const isEditing = editingRoomId === group.ids[0] // We use the first ID as a proxy for the group edit

                                        return (
                                            <div key={idx} className={`p-4 rounded-xl border transition-all shadow-sm flex flex-col justify-between ${isEditing ? 'bg-indigo-50 border-indigo-300 ring-2 ring-indigo-200' : 'bg-white border-gray-200'}`}>
                                                {isEditing ? (
                                                    <div className="space-y-3">
                                                        <div>
                                                            <label className="block text-[10px] uppercase font-bold text-indigo-400 mb-1">Capacity</label>
                                                            <input
                                                                type="number"
                                                                value={editRoomForm.capacity_seats}
                                                                onChange={e => setEditRoomForm({ ...editRoomForm, capacity_seats: parseInt(e.target.value) || 0 })}
                                                                className="w-full px-2 py-1 border border-indigo-200 rounded"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="block text-[10px] uppercase font-bold text-indigo-400 mb-1">Details</label>
                                                            <input
                                                                type="text"
                                                                value={editRoomForm.details}
                                                                onChange={e => setEditRoomForm({ ...editRoomForm, details: e.target.value })}
                                                                className="w-full px-2 py-1 border border-indigo-200 rounded"
                                                            />
                                                        </div>
                                                        <div className="flex gap-2 pt-2">
                                                            <button
                                                                onClick={async () => {
                                                                    // Update all IDs in this group
                                                                    const { error } = await supabase.from('rooms').update({
                                                                        capacity_seats: editRoomForm.capacity_seats,
                                                                        details: editRoomForm.details
                                                                    }).in('id', group.ids)

                                                                    if (error) alert("Update failed")
                                                                    else {
                                                                        setRooms(rooms.map((r: any) => group.ids.includes(r.id) ? { ...r, capacity_seats: editRoomForm.capacity_seats, details: editRoomForm.details } : r))
                                                                        setEditingRoomId(null)
                                                                    }
                                                                }}
                                                                className="bg-indigo-600 text-white px-3 py-1 rounded text-xs font-bold uppercase transition-transform hover:scale-105"
                                                            >
                                                                Apply to {group.count} Rooms
                                                            </button>
                                                            <button onClick={() => setEditingRoomId(null)} className="text-gray-500 text-xs font-bold uppercase hover:underline">Cancel</button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div>
                                                            <div className="text-2xl font-bold text-gray-800">{group.count} <span className="text-sm font-medium text-gray-500">rooms</span></div>
                                                            <div className="text-indigo-600 font-medium mt-1">{group.capacity} Seats per room</div>
                                                            {group.details && <div className="text-sm text-gray-500 mt-2 bg-gray-100 px-2 py-1 rounded inline-block">{group.details}</div>}
                                                        </div>
                                                        <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between items-center text-sm">
                                                            <div className="flex gap-3">
                                                                <button
                                                                    onClick={() => {
                                                                        setEditingRoomId(group.ids[0])
                                                                        setEditRoomForm({ capacity_seats: group.capacity, details: group.details })
                                                                    }}
                                                                    className="text-indigo-600 hover:text-indigo-800 font-medium"
                                                                >
                                                                    Edit Group
                                                                </button>
                                                                <button
                                                                    onClick={() => {
                                                                        if (confirm(`Delete one of these ${group.capacity}-seater rooms?`)) {
                                                                            handleDeleteRoom(group.ids[group.ids.length - 1])
                                                                        }
                                                                    }}
                                                                    className="text-red-500 hover:text-red-700 font-medium opacity-60 hover:opacity-100"
                                                                >
                                                                    Remove 1
                                                                </button>
                                                            </div>
                                                            <span className="text-gray-400 font-mono text-xs">Cap: {group.count * group.capacity}</span>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
                        <Home className="w-16 h-16 mb-4 opacity-20" />
                        <p className="text-lg font-medium text-gray-500">Select an ashram to manage its rooms</p>
                    </div>
                )}
            </div>
        </div>
    )
}

import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabaseClient'
import { Users, Plus, Trash2, Upload } from 'lucide-react'
import * as xlsx from 'xlsx'

export default function BACESManagement() {
    const [baces, setBaces] = useState<any[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [loading, setLoading] = useState(false)

    // Form State
    const [name, setName] = useState('')
    const [congregation, setCongregation] = useState(0)
    const [youthPrabhujis, setYouthPrabhujis] = useState(0)
    const [youthMatajis, setYouthMatajis] = useState(0)

    // Edit State
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editForm, setEditForm] = useState<any>(null)

    useEffect(() => {
        fetchBaces()
    }, [])

    async function fetchBaces() {
        const { data, error } = await supabase.from('baces').select('*').order('created_at', { ascending: true })
        if (error) console.error('Error fetching BACES:', error)
        else setBaces(data || [])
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

                const newBaces = data
                    .filter((row: any) => {
                        const name = row['Bace Name'] || row['BACE Name'] || row['Base Name']
                        return name && name !== 'SUM OF CONGREGATION' && !name.includes('---') && !name.includes('TOTAL')
                    })
                    .map((row: any) => ({
                        name: row['Bace Name'] || row['BACE Name'] || row['Base Name'],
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
                        fetchBaces()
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

    async function handleAddBace(e: any) {
        e.preventDefault()
        if (!name.trim()) return

        const newBace = {
            name,
            congregation: parseInt(congregation as any) || 0,
            youth_prabhujis: parseInt(youthPrabhujis as any) || 0,
            youth_matajis: parseInt(youthMatajis as any) || 0
        }

        const { data, error } = await supabase.from('baces').insert([newBace]).select()
        if (error) {
            console.error('Error adding BACE:', error)
            alert('Failed to add BACE')
        } else if (data) {
            setBaces([...baces, data[0]])
            // Reset form
            setName('')
            setCongregation(0)
            setYouthPrabhujis(0)
            setYouthMatajis(0)
        }
    }

    async function handleDelete(id: string) {
        if (!confirm('Are you sure you want to delete this BACE? This will also remove any room allotments associated with it.')) return;

        const { error } = await supabase.from('baces').delete().eq('id', id)
        if (error) console.error('Error deleting BACE:', error)
        else setBaces(baces.filter(b => b.id !== id))
    }

    function handleEditBace(bace: any) {
        setEditingId(bace.id)
        setEditForm({ ...bace })
    }

    async function handleUpdateBace() {
        if (!editForm.name.trim()) return

        const { error } = await supabase
            .from('baces')
            .update({
                name: editForm.name,
                congregation: parseInt(editForm.congregation) || 0,
                youth_prabhujis: parseInt(editForm.youth_prabhujis) || 0,
                youth_matajis: parseInt(editForm.youth_matajis) || 0
            })
            .eq('id', editingId)

        if (error) {
            console.error('Error updating BACE:', error)
            alert('Failed to update BACE')
        } else {
            setBaces(baces.map(b => b.id === editingId ? editForm : b))
            setEditingId(null)
            setEditForm(null)
        }
    }

    return (
        <div className="p-6 h-full flex flex-col gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden flex flex-col flex-1 min-h-0">
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
                    <div>
                        <h2 className="text-lg font-bold text-gray-800 flex items-center">
                            <Users className="w-5 h-5 mr-2" /> BACES Directory
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">Bhakti Vedanta Academy for Culture and Education management</p>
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
                            className={`bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 rounded-lg font-bold transition-all shadow-sm flex items-center ${loading ? 'opacity-50 cursor-not-allowed' : 'active:scale-95'}`}
                        >
                            <Upload className="w-4 h-4 mr-2" /> {loading ? 'Importing...' : 'Import BACES Excel'}
                        </button>
                    </div>
                </div>

                {/* ADD form */}
                <div className="p-5 border-b border-gray-200 bg-white">
                    <form onSubmit={handleAddBace} className="flex flex-wrap items-end gap-4">
                        <div className="flex-1 min-w-[200px]">
                            <label className="block text-sm font-medium text-gray-700 mb-1">BACE Name</label>
                            <input
                                type="text" required value={name} onChange={e => setName(e.target.value)}
                                placeholder="e.g. Shantipur BACE"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Congregation</label>
                            <input
                                type="number" min="0" value={congregation} onChange={e => setCongregation(Number(e.target.value))}
                                className="w-28 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Youth Prabhujis</label>
                            <input
                                type="number" min="0" value={youthPrabhujis} onChange={e => setYouthPrabhujis(Number(e.target.value))}
                                className="w-28 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Youth Matajis</label>
                            <input
                                type="number" min="0" value={youthMatajis} onChange={e => setYouthMatajis(Number(e.target.value))}
                                className="w-28 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>
                        <button type="submit" className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg transition-colors flex items-center font-medium">
                            <Plus className="w-4 h-4 mr-2" /> Add BACE
                        </button>
                    </form>
                </div>

                {/* List */}
                <div className="overflow-auto flex-1">
                    <table className="w-full text-left border-collapse relative">
                        <thead className="sticky top-0 z-10">
                            <tr className="bg-gray-50 border-b border-gray-200">
                                <th className="px-6 py-3 text-sm font-semibold text-gray-600">Name</th>
                                <th className="px-6 py-3 text-sm font-semibold text-gray-600">Congregation</th>
                                <th className="px-6 py-3 text-sm font-semibold text-gray-600">Youth Prabhujis</th>
                                <th className="px-6 py-3 text-sm font-semibold text-gray-600">Youth Matajis</th>
                                <th className="px-6 py-3 text-sm font-semibold text-gray-600 border-l border-gray-200">Total Devotees</th>
                                <th className="px-6 py-3 text-sm font-semibold text-gray-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {baces.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-8 text-center text-gray-500 italic">No BACES entered yet.</td>
                                </tr>
                            ) : (
                                baces.map((bace) => {
                                    if (editingId === bace.id) {
                                        return (
                                            <tr key={bace.id} className="bg-indigo-50 border-b border-indigo-100">
                                                <td className="px-6 py-4">
                                                    <input
                                                        type="text"
                                                        value={editForm.name}
                                                        onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                                                        className="w-full px-2 py-1 border border-indigo-300 rounded focus:ring-2 focus:ring-indigo-500"
                                                    />
                                                </td>
                                                <td className="px-6 py-4">
                                                    <input
                                                        type="number"
                                                        value={editForm.congregation}
                                                        onChange={e => setEditForm({ ...editForm, congregation: parseInt(e.target.value) || 0 })}
                                                        className="w-20 px-2 py-1 border border-indigo-300 rounded focus:ring-2 focus:ring-indigo-500"
                                                    />
                                                </td>
                                                <td className="px-6 py-4">
                                                    <input
                                                        type="number"
                                                        value={editForm.youth_prabhujis}
                                                        onChange={e => setEditForm({ ...editForm, youth_prabhujis: parseInt(e.target.value) || 0 })}
                                                        className="w-20 px-2 py-1 border border-indigo-300 rounded focus:ring-2 focus:ring-indigo-500"
                                                    />
                                                </td>
                                                <td className="px-6 py-4">
                                                    <input
                                                        type="number"
                                                        value={editForm.youth_matajis}
                                                        onChange={e => setEditForm({ ...editForm, youth_matajis: parseInt(e.target.value) || 0 })}
                                                        className="w-20 px-2 py-1 border border-indigo-300 rounded focus:ring-2 focus:ring-indigo-500"
                                                    />
                                                </td>
                                                <td className="px-6 py-4 font-bold">-</td>
                                                <td className="px-6 py-4 flex items-center gap-2">
                                                    <button onClick={handleUpdateBace} className="text-green-600 hover:text-green-800 font-bold text-xs uppercase">Save</button>
                                                    <button onClick={() => setEditingId(null)} className="text-gray-500 hover:text-gray-700 font-bold text-xs uppercase">Cancel</button>
                                                </td>
                                            </tr>
                                        )
                                    }

                                    const total = bace.congregation + bace.youth_prabhujis + bace.youth_matajis
                                    return (
                                        <tr key={bace.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                                            <td className="px-6 py-4 font-medium text-gray-900">{bace.name}</td>
                                            <td className="px-6 py-4 text-gray-600">{bace.congregation}</td>
                                            <td className="px-6 py-4 text-gray-600">{bace.youth_prabhujis}</td>
                                            <td className="px-6 py-4 text-gray-600">{bace.youth_matajis}</td>
                                            <td className="px-6 py-4 font-bold text-indigo-700 border-l border-gray-100">{total}</td>
                                            <td className="px-6 py-4 flex items-center gap-3">
                                                <button onClick={() => handleEditBace(bace)} className="text-gray-400 hover:text-indigo-600 transition-colors">
                                                    Edit
                                                </button>
                                                <button onClick={() => handleDelete(bace.id)} className="text-gray-400 hover:text-red-500 transition-colors">
                                                    <Trash2 className="w-5 h-5" />
                                                </button>
                                            </td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}

import React, { useState } from 'react';
import { Plus, Edit3, ArrowDownUp, AlertTriangle } from 'lucide-react';
import { adjustProductStock, saveCategory, saveProduct } from '../../services/firestoreService';
import { formatDateTime, formatRupiah } from '../../lib/format';
import { SIMKANTIN_IMAGES } from '../../lib/images';
import type {
  InventoryMoveType,
  InventoryMovement,
  Product,
  ProductCategory,
  UserProfile,
} from '../../types/simkantin';
import { Modal, SafeImage, StatusText, useToast } from '../ui/Primitives';

const PRESET_IMAGES = [
  { label: 'Nasi Ayam', url: SIMKANTIN_IMAGES.nasiAyam },
  { label: 'Roti Bakar', url: SIMKANTIN_IMAGES.rotiBakar },
  { label: 'Susu Cokelat', url: SIMKANTIN_IMAGES.susuCoklat },
  { label: 'Risoles Snack', url: SIMKANTIN_IMAGES.risolesSnack },
  { label: 'Buah Potong', url: SIMKANTIN_IMAGES.buahPotong },
];

export function ProductsView({
  profile,
  products,
  categories,
  onRefresh,
}: {
  profile: UserProfile;
  products: Product[];
  categories: ProductCategory[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState(10000);
  const [costPrice, setCostPrice] = useState(6000);
  const [stock, setStock] = useState(20);
  const [minStock, setMinStock] = useState(5);
  const [unit, setUnit] = useState('porsi');
  const [imageUrl, setImageUrl] = useState<string>(SIMKANTIN_IMAGES.nasiAyam);
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);

  const [editingCategory, setEditingCategory] = useState<ProductCategory | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catSortOrder, setCatSortOrder] = useState(1);
  const [catActive, setCatActive] = useState(true);

  const openNew = () => {
    setEditing(null);
    setSku('');
    setName('');
    setCategoryId(categories[0]?.id || 'CAT-MAKANAN');
    setPrice(10000);
    setCostPrice(6000);
    setStock(20);
    setMinStock(5);
    setUnit('porsi');
    setImageUrl(SIMKANTIN_IMAGES.nasiAyam);
    setDescription('');
    setActive(true);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setSku(p.sku);
    setName(p.name);
    setCategoryId(p.categoryId);
    setPrice(p.price);
    setCostPrice(p.costPrice || 0);
    setStock(p.stock);
    setMinStock(p.minStock);
    setUnit(p.unit);
    setImageUrl(p.imageUrl || SIMKANTIN_IMAGES.nasiAyam);
    setDescription(p.description || '');
    setActive(p.active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === categoryId);
    try {
      await saveProduct({
        actor: profile,
        existingId: editing?.id,
        data: {
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          categoryId: categoryId || 'CAT-LAIN',
          categoryName: cat?.name || 'Lainnya',
          price: Math.max(0, Math.floor(price)),
          costPrice: Math.max(0, Math.floor(costPrice)),
          stock: Math.max(0, Math.floor(stock)),
          minStock: Math.max(0, Math.floor(minStock)),
          unit: unit.trim() || 'pcs',
          imageUrl: imageUrl.trim(),
          description: description.trim(),
          active,
        },
      });
      pushToast('success', editing ? 'Produk diperbarui' : 'Produk ditambahkan', name);
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal menyimpan produk', err instanceof Error ? err.message : undefined);
    }
  };

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setNewCatName('');
    setCatDescription('');
    setCatSortOrder(categories.length + 1);
    setCatActive(true);
  };

  const openCategoryModal = () => {
    resetCategoryForm();
    setCatModal(true);
  };

  const startEditCategory = (cat: ProductCategory) => {
    setEditingCategory(cat);
    setNewCatName(cat.name);
    setCatDescription(cat.description || '');
    setCatSortOrder(cat.sortOrder ?? 1);
    setCatActive(cat.active);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await saveCategory({
        ...(editingCategory ? { id: editingCategory.id } : {}),
        name: newCatName.trim().slice(0, 80),
        description: catDescription.trim().slice(0, 200),
        active: catActive,
        sortOrder: Math.max(0, Math.floor(catSortOrder)),
      });
      pushToast('success', editingCategory ? 'Kategori diperbarui' : 'Kategori ditambahkan', newCatName.trim());
      resetCategoryForm();
      await onRefresh();
    } catch (err) {
      pushToast('error', editingCategory ? 'Gagal memperbarui kategori' : 'Gagal menambah kategori', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">Manajemen Produk & Menu</h2>
          <p className="text-xs text-[#646A75] mt-0.5">Atur harga jual, harga modal, kategori, foto studio, dan ketersediaan menu.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={openCategoryModal} className="px-3.5 py-2 text-xs font-medium bg-white border border-[#D9DCE2] text-[#243B64] rounded-lg cursor-pointer">
            Kelola Kategori
          </button>
          <button type="button" onClick={openNew} className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Tambah Produk</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {products.length === 0 ? (
          <div className="col-span-full bg-white border border-[#EAE2D3] rounded-xl p-10 text-center text-xs text-[#646A75]">
            Belum ada produk. Tambahkan menu baru atau muat katalog awal dari Dashboard.
          </div>
        ) : (
          products.map((p) => (
            <div key={p.id} className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] w-full bg-[#F5F0E6]">
                <SafeImage src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-[#646A75]">
                    <span className="font-mono">{p.sku}</span>
                    <StatusText label={p.active ? 'Aktif' : 'Nonaktif'} tone={p.active ? 'navy' : 'crimson'} />
                  </div>
                  <h4 className="text-sm font-semibold text-[#30343B] mt-1">{p.name}</h4>
                  <p className="text-[11px] text-[#646A75] mt-0.5">{p.categoryName || p.categoryId}</p>
                </div>
                <div className="pt-2.5 border-t border-[#F2F3F5] flex items-end justify-between">
                  <div>
                    <p className="text-base font-display font-semibold text-[#243B64] tabular-nums">{formatRupiah(p.price)}</p>
                    <p className={`text-[11px] tabular-nums ${p.stock <= p.minStock ? 'text-[#A63A3A] font-medium' : 'text-[#646A75]'}`}>
                      Stok: {p.stock} {p.unit}
                    </p>
                  </div>
                  <button type="button" onClick={() => openEdit(p)} className="p-2 text-[#243B64] hover:bg-[#F5F0E6] rounded-lg cursor-pointer" title="Edit produk">
                    <Edit3 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <Modal open={modalOpen} title={editing ? 'Edit Produk' : 'Tambah Produk Baru'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block font-medium mb-1">Kode SKU</label><input type="text" required value={sku} onChange={(e) => setSku(e.target.value)} placeholder="MKN-002" className="w-full px-3 py-2 font-mono border border-[#D9DCE2] rounded-lg" /></div>
            <div>
              <label className="block font-medium mb-1">Kategori</label>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg bg-white">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                {categories.length === 0 && <option value="CAT-MAKANAN">Makanan</option>}
              </select>
            </div>
          </div>
          <div><label className="block font-medium mb-1">Nama Produk</label><input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="block font-medium mb-1">Harga Jual (Rp)</label><input type="number" min={0} required value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
            <div><label className="block font-medium mb-1">Harga Modal (Rp)</label><input type="number" min={0} value={costPrice} onChange={(e) => setCostPrice(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="block font-medium mb-1">Stok</label><input type="number" min={0} required value={stock} onChange={(e) => setStock(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
            <div><label className="block font-medium mb-1">Stok Min</label><input type="number" min={0} required value={minStock} onChange={(e) => setMinStock(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
            <div><label className="block font-medium mb-1">Satuan</label><input type="text" required value={unit} onChange={(e) => setUnit(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" /></div>
          </div>
          <div>
            <label className="block font-medium mb-1">Pilih Foto Menu</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {PRESET_IMAGES.map((img) => (
                <button key={img.label} type="button" onClick={() => setImageUrl(img.url)} className={`px-2.5 py-1 rounded border text-[11px] cursor-pointer ${imageUrl === img.url ? 'bg-[#243B64] text-white border-[#243B64]' : 'bg-white border-[#D9DCE2]'}`}>
                  {img.label}
                </button>
              ))}
            </div>
            <input type="text" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="URL gambar..." className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" />
          </div>
          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>Tampilkan dan aktifkan produk di POS</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">Batal</button>
            <button type="submit" className="px-5 py-2 font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer">Simpan Produk</button>
          </div>
        </form>
      </Modal>

      <Modal open={catModal} title="Kelola & Edit Kategori Menu" onClose={() => setCatModal(false)}>
        <div className="space-y-5 text-xs">
          <form onSubmit={handleSaveCategory} className="space-y-3 pb-4 border-b border-[#EAE2D3]">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-[#243B64]">
                {editingCategory ? `Edit Kategori: ${editingCategory.name}` : 'Tambah Kategori Baru'}
              </p>
              {editingCategory && (
                <button
                  type="button"
                  onClick={resetCategoryForm}
                  className="text-[11px] font-medium text-[#A63A3A] hover:underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block font-medium mb-1">Nama Kategori</label>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Mis: Perlengkapan Sekolah"
                  className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Urutan</label>
                <input
                  type="number"
                  min={0}
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">Keterangan (Opsional)</label>
              <input
                type="text"
                value={catDescription}
                onChange={(e) => setCatDescription(e.target.value)}
                placeholder="Deskripsi singkat kategori..."
                className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={catActive} onChange={(e) => setCatActive(e.target.checked)} />
              <span>Kategori aktif dan tampil di POS</span>
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setCatModal(false)} className="px-4 py-2 text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">
                Tutup
              </button>
              <button type="submit" className="px-4 py-2 font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer">
                {editingCategory ? 'Simpan Perubahan' : 'Tambah Kategori'}
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            <p className="font-semibold text-[#646A75] text-[11px]">Daftar Kategori ({categories.length})</p>
            {categories.length === 0 ? (
              <p className="text-[#646A75] py-3 text-center">Belum ada kategori terdaftar.</p>
            ) : (
              [...categories]
                .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
                .map((cat) => (
                  <div
                    key={cat.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border ${
                      editingCategory?.id === cat.id
                        ? 'bg-[#F5F0E6] border-[#C6A66B]'
                        : 'bg-[#FAF9F6] border-[#EAE2D3]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#30343B] truncate">{cat.name}</span>
                        <StatusText label={cat.active ? 'Aktif' : 'Nonaktif'} tone={cat.active ? 'navy' : 'crimson'} />
                      </div>
                      <p className="text-[11px] text-[#646A75] truncate mt-0.5">
                        {cat.description || 'Tanpa keterangan'} · Urutan {cat.sortOrder ?? '-'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditCategory(cat)}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#243B64] bg-white border border-[#D9DCE2] rounded-md hover:bg-[#F5F0E6] shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function InventoryView({
  profile,
  products,
  movements,
  onRefresh,
}: {
  profile: UserProfile;
  products: Product[];
  movements: InventoryMovement[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<InventoryMoveType>('IN');
  const [quantity, setQuantity] = useState(10);
  const [reason, setReason] = useState('Barang masuk dari supplier');
  const [saving, setSaving] = useState(false);

  const lowStock = products.filter((p) => p.active && p.stock <= p.minStock);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setSaving(true);
    try {
      const next = await adjustProductStock({ actor: profile, product, type, quantity, reason });
      pushToast('success', 'Mutasi stok berhasil', `${product.name}: stok akhir ${next} ${product.unit}`);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Mutasi stok gagal', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      {lowStock.length > 0 && (
        <div className="bg-[#FDF5F5] border border-[#A63A3A]/30 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#A63A3A] shrink-0 mt-0.5" />
          <div className="text-xs text-[#A63A3A]">
            <p className="font-semibold">Peringatan Stok Minimum ({lowStock.length} produk)</p>
            <p className="mt-0.5">{lowStock.map((p) => `${p.name} (sisa ${p.stock})`).join(' · ')}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#243B64] flex items-center gap-2">
            <ArrowDownUp className="w-4 h-4 text-[#C6A66B]" />
            <span>Catat Mutasi Stok / Opname</span>
          </h3>
          <form onSubmit={handleAdjust} className="space-y-3 text-xs">
            <div>
              <label className="block font-medium mb-1">Produk</label>
              <select required value={productId} onChange={(e) => setProductId(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg bg-white">
                <option value="">-- Pilih Produk --</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (stok: {p.stock} {p.unit})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Jenis Mutasi</label>
              <select value={type} onChange={(e) => setType(e.target.value as InventoryMoveType)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg bg-white">
                <option value="IN">Barang Masuk (+)</option>
                <option value="OUT">Barang Keluar (−)</option>
                <option value="DAMAGED">Barang Rusak / Kedaluwarsa (−)</option>
                <option value="RETURN">Pengembalian (+)</option>
                <option value="OPNAME_ADJUST">Stok Opname (Set Nilai Akhir)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">{type === 'OPNAME_ADJUST' ? 'Jumlah Stok Fisik Akhir' : 'Kuantitas'}</label>
              <input type="number" min={0} required value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" />
            </div>
            <div>
              <label className="block font-medium mb-1">Alasan / Catatan</label>
              <input type="text" required value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" />
            </div>
            <button type="submit" disabled={saving || !productId} className="w-full py-2.5 bg-[#243B64] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Simpan Mutasi Stok'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-8 bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Riwayat Mutasi Persediaan (Immutable)</div>
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
                  <th className="py-2.5 px-4">Waktu / Jenis</th>
                  <th className="py-2.5 px-4">Produk</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-4 text-right">Awal → Akhir</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-xs">
                {movements.length === 0 ? (
                  <tr><td colSpan={5} className="py-10 text-center text-[#646A75]">Belum ada riwayat mutasi stok.</td></tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <StatusText label={m.type} tone={m.type === 'IN' || m.type === 'RETURN' ? 'gold' : m.type === 'DAMAGED' ? 'crimson' : 'navy'} />
                        <p className="text-[10px] text-[#646A75]">{formatDateTime(m.createdAt)}</p>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#30343B]">{m.productName || m.productId}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{m.quantity}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-[#646A75]">{m.stockBefore} → <strong className="text-[#243B64]">{m.stockAfter}</strong></td>
                      <td className="py-2.5 px-4 text-[#646A75]">{m.reason || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Download, Printer, ShieldCheck, Database, Cpu, Layers, Edit3 } from 'lucide-react';
import { fetchAuditLogs, fetchUsers, saveSystemSettings, updateUserDetails, updateUserRole } from '../../services/firestoreService';
import { exportToCsv, formatDateTime, formatRupiah } from '../../lib/format';
import {
  ROLE_LABELS,
  type AuditLog,
  type Product,
  type Sale,
  type Student,
  type SystemSettings,
  type UserProfile,
  type UserRole,
  type Wallet,
  type WalletTransaction,
} from '../../types/simkantin';
import { Modal, StatusText, useToast } from '../ui/Primitives';

export function ReportsView({
  students,
  wallets,
  products,
  sales,
  walletTx,
}: {
  students: Student[];
  wallets: Wallet[];
  products: Product[];
  sales: Sale[];
  walletTx: WalletTransaction[];
}) {
  const completedSales = sales.filter((s) => s.status === 'COMPLETED');
  const totalRevenue = completedSales.reduce((a, b) => a + b.total, 0);
  const walletLiability = wallets.reduce((a, b) => a + b.balance, 0);
  const totalTopup = walletTx.filter((t) => t.type === 'TOP_UP').reduce((a, b) => a + b.amount, 0);
  const totalRefund = walletTx.filter((t) => t.type === 'REFUND').reduce((a, b) => a + b.amount, 0);

  const exportSales = () => {
    exportToCsv(
      'laporan-keuangan-simkantin.csv',
      ['No Struk', 'Tanggal', 'Siswa', 'Metode', 'Total Penjualan', 'Status'],
      sales.map((s) => [s.receiptNumber, formatDateTime(s.createdAt), s.studentName || 'Tunai', s.paymentMethod, s.total, s.status])
    );
  };

  const exportWallets = () => {
    exportToCsv(
      'laporan-wallet-siswa.csv',
      ['ID Siswa', 'Nama Siswa', 'Saldo Tersimpan', 'Batas Harian', 'Status'],
      wallets.map((w) => [w.studentId, w.studentName || '-', w.balance, w.dailySpendingLimit, w.status])
    );
  };

  return (
    <div className="space-y-6 max-w-[1360px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">Laporan Keuangan & Operasional</h2>
          <p className="text-xs text-[#646A75] mt-0.5">Memisahkan secara tegas antara pendapatan penjualan kantin dan kewajiban saldo siswa.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportSales} className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#D9DCE2] text-[#243B64] rounded-lg cursor-pointer">
            <Download className="w-3.5 h-3.5" />CSV Penjualan
          </button>
          <button type="button" onClick={exportWallets} className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#D9DCE2] text-[#243B64] rounded-lg cursor-pointer">
            <Download className="w-3.5 h-3.5" />CSV Wallet
          </button>
          <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer">
            <Printer className="w-3.5 h-3.5" />Cetak / PDF
          </button>
        </div>
      </div>

      {/* Explicit Accounting Separation */}
      <div className="bg-white border border-[#EAE2D3] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y divide-[#F2F3F5]">
        <div className="p-5">
          <p className="text-xs text-[#646A75]">Pendapatan Penjualan Kantin</p>
          <p className="text-xl font-display font-semibold text-[#243B64] tabular-nums mt-1.5">{formatRupiah(totalRevenue)}</p>
          <p className="text-[11px] text-[#646A75] mt-0.5">{completedSales.length} transaksi selesai</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#646A75]">Kewajiban Saldo Siswa</p>
          <p className="text-xl font-display font-semibold text-[#A6864C] tabular-nums mt-1.5">{formatRupiah(walletLiability)}</p>
          <p className="text-[11px] text-[#646A75] mt-0.5">Bukan pendapatan kantin</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#646A75]">Total Dana Top-Up Masuk</p>
          <p className="text-xl font-display font-semibold text-[#243B64] tabular-nums mt-1.5">{formatRupiah(totalTopup)}</p>
          <p className="text-[11px] text-[#646A75] mt-0.5">Dari kasir & orang tua</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#646A75]">Total Refund</p>
          <p className="text-xl font-display font-semibold text-[#A63A3A] tabular-nums mt-1.5">{formatRupiah(totalRefund)}</p>
          <p className="text-[11px] text-[#646A75] mt-0.5">Transaksi pembalik</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Ringkasan Saldo Per Siswa</div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#F2F3F5] text-[11px] text-[#646A75]">
                  <th className="py-2.5 px-4">Siswa</th>
                  <th className="py-2.5 px-4">Kelas</th>
                  <th className="py-2.5 px-4 text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5]">
                {students.map((s) => {
                  const w = wallets.find((x) => x.studentId === s.id);
                  return (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4 font-medium text-[#30343B]">{s.fullName}</td>
                      <td className="py-2.5 px-4 text-[#646A75]">{s.className}</td>
                      <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-[#243B64]">{formatRupiah(w?.balance || 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Laporan Stok Persediaan</div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#F2F3F5] text-[11px] text-[#646A75]">
                  <th className="py-2.5 px-4">Produk</th>
                  <th className="py-2.5 px-4 text-right">Stok</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5]">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-medium text-[#30343B]">{p.name}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{p.stock} {p.unit}</td>
                    <td className="py-2.5 px-4">
                      <StatusText
                        label={p.stock <= 0 ? 'Habis' : p.stock <= p.minStock ? 'Menipis' : 'Aman'}
                        tone={p.stock <= 0 ? 'crimson' : p.stock <= p.minStock ? 'gold' : 'navy'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function UsersView({ students }: { students: Student[] }) {
  const { pushToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('ORANG_TUA');
  const [editStatus, setEditStatus] = useState<'ACTIVE' | 'INACTIVE' | 'SUSPENDED'>('ACTIVE');
  const [editStudentId, setEditStudentId] = useState('');
  const [editLinkedIds, setEditLinkedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setUsers(await fetchUsers());
    } catch (err) {
      pushToast('error', 'Gagal memuat daftar pengguna', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRoleChange = async (u: UserProfile, role: UserRole) => {
    try {
      await updateUserRole(u.uid, role, u.linkedStudentIds, u.studentId);
      pushToast('success', 'Peran diperbarui', `${u.displayName} → ${ROLE_LABELS[role]}`);
      await load();
    } catch (err) {
      pushToast('error', 'Gagal mengubah peran', err instanceof Error ? err.message : undefined);
    }
  };

  const handleLinkChild = async (u: UserProfile, studentId: string) => {
    if (!studentId) return;
    const current = u.linkedStudentIds || [];
    const next = current.includes(studentId) ? current.filter((x) => x !== studentId) : [...current, studentId];
    try {
      await updateUserRole(u.uid, u.role, next, u.studentId);
      pushToast('success', 'Relasi anak diperbarui', u.displayName);
      await load();
    } catch (err) {
      pushToast('error', 'Gagal memperbarui relasi', err instanceof Error ? err.message : undefined);
    }
  };

  const openEditUser = (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.displayName);
    setEditPhone(u.phone || '');
    setEditRole(u.role);
    setEditStatus(u.status);
    setEditStudentId(u.studentId || '');
    setEditLinkedIds(u.linkedStudentIds || []);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    try {
      await updateUserDetails({
        targetUid: editingUser.uid,
        displayName: editName,
        phone: editPhone,
        role: editRole,
        status: editStatus,
        studentId: editStudentId,
        linkedStudentIds: editLinkedIds,
      });
      pushToast('success', 'Profil pengguna diperbarui', editName);
      setEditingUser(null);
      await load();
    } catch (err) {
      pushToast('error', 'Gagal memperbarui pengguna', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1360px] mx-auto">
      <div>
        <h2 className="font-display text-xl font-semibold text-[#243B64]">Manajemen Akun & Peran (RBAC)</h2>
        <p className="text-xs text-[#646A75] mt-0.5">Tetapkan 7 peran pengguna dan hubungkan akun orang tua dengan satu atau lebih anak.</p>
      </div>
      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-[#FAF9F6] border-b border-[#F2F3F5] text-[11px] text-[#646A75]">
              <th className="py-3 px-4">Nama & Email</th>
              <th className="py-3 px-4">Peran</th>
              <th className="py-3 px-4">Relasi Anak (Orang Tua)</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5]">
            {loading ? (
              <tr><td colSpan={5} className="py-8 text-center text-[#646A75]">Memuat akun...</td></tr>
            ) : (
              users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#30343B]">{u.displayName}</p>
                    <p className="text-[11px] text-[#646A75]">{u.email}{u.phone ? ` · ${u.phone}` : ''}</p>
                  </td>
                  <td className="py-3 px-4">
                    <select value={u.role} onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)} className="px-2.5 py-1.5 border border-[#D9DCE2] rounded-lg bg-white text-xs">
                      {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    {u.role === 'ORANG_TUA' ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(u.linkedStudentIds || []).map((id) => {
                          const s = students.find((x) => x.id === id);
                          return <span key={id} className="text-[11px] text-[#243B64] font-medium">{s?.fullName || id} ·</span>;
                        })}
                        <select value="" onChange={(e) => void handleLinkChild(u, e.target.value)} className="px-2 py-1 text-[11px] border border-[#D9DCE2] rounded bg-white">
                          <option value="">+ Tambah/Hapus Anak</option>
                          {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.className})</option>)}
                        </select>
                      </div>
                    ) : u.role === 'SISWA' ? (
                      <span className="text-[11px] text-[#646A75]">{students.find((x) => x.id === u.studentId)?.fullName || u.studentId || 'Belum ditautkan'}</span>
                    ) : (
                      <span className="text-[#646A75]">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4"><StatusText label={u.status} tone={u.status === 'ACTIVE' ? 'navy' : 'crimson'} /></td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openEditUser(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#243B64] hover:bg-[#F5F0E6] rounded-md cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal open={Boolean(editingUser)} title="Edit Akun Pengguna" subtitle={editingUser?.email} onClose={() => setEditingUser(null)}>
        <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Nama Lengkap</label>
            <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D9DCE2] rounded-lg" />
          </div>
          <div>
            <label className="block font-medium mb-1">Nomor Telepon / WhatsApp</label>
            <input type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="08xxxxxxxxxx" className="w-full px-3 py-2 text-sm border border-[#D9DCE2] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Peran</label>
              <select value={editRole} onChange={(e) => setEditRole(e.target.value as UserRole)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg bg-white">
                {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Status Akun</label>
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED')} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg bg-white">
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>
          {editRole === 'SISWA' && (
            <div>
              <label className="block font-medium mb-1">Tautkan ke Data Siswa</label>
              <select value={editStudentId} onChange={(e) => setEditStudentId(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg bg-white">
                <option value="">-- Belum Ditautkan --</option>
                {students.map((s) => <option key={s.id} value={s.id}>{s.fullName} ({s.nis} · {s.className})</option>)}
              </select>
            </div>
          )}
          {editRole === 'ORANG_TUA' && (
            <div>
              <label className="block font-medium mb-1.5">Anak yang Terhubung (bisa lebih dari satu)</label>
              <div className="max-h-40 overflow-y-auto border border-[#D9DCE2] rounded-lg p-2.5 space-y-1.5">
                {students.length === 0 ? (
                  <p className="text-[#646A75]">Belum ada data siswa.</p>
                ) : (
                  students.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editLinkedIds.includes(s.id)}
                        onChange={() =>
                          setEditLinkedIds((prev) =>
                            prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                          )
                        }
                      />
                      <span>{s.fullName} ({s.nis} · {s.className})</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer disabled:opacity-60">
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function SettingsView({ settings, onRefresh }: { settings: SystemSettings | null; onRefresh: () => Promise<void> }) {
  const { pushToast } = useToast();
  const [schoolName, setSchoolName] = useState(settings?.schoolName || 'SD Islam Al Ikhlas');
  const [canteenName, setCanteenName] = useState(settings?.canteenName || 'Kantin Digital Al Ikhlas');
  const [operatingHours, setOperatingHours] = useState(settings?.operatingHours || '07:00 – 15:00 WIB');
  const [minTopup, setMinTopup] = useState(settings?.minTopupAmount || 10000);
  const [maxTopup, setMaxTopup] = useState(settings?.maxTopupAmount || 500000);
  const [maxDaily, setMaxDaily] = useState(settings?.maxDailyLimitPolicy || 50000);
  const [lowThreshold, setLowThreshold] = useState(settings?.lowBalanceThreshold || 15000);
  const [allowCashOffline, setAllowCashOffline] = useState(settings?.allowCashOffline ?? true);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    void fetchAuditLogs().then(setAuditLogs).catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveSystemSettings({
        schoolName,
        canteenName,
        operatingHours,
        minTopupAmount: minTopup,
        maxTopupAmount: maxTopup,
        maxDailyLimitPolicy: maxDaily,
        lowBalanceThreshold: lowThreshold,
        allowCashOffline,
        topupPresets: [10000, 20000, 50000, 100000],
      });
      pushToast('success', 'Pengaturan sistem disimpan');
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal menyimpan pengaturan', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6 max-w-[1100px] mx-auto">
      <form onSubmit={handleSave} className="bg-white border border-[#EAE2D3] rounded-xl p-6 space-y-4 text-xs">
        <h2 className="font-display text-lg font-semibold text-[#243B64]">Pengaturan Kebijakan Kantin</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="block font-medium mb-1">Nama Sekolah</label><input type="text" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" /></div>
          <div><label className="block font-medium mb-1">Nama Kantin</label><input type="text" value={canteenName} onChange={(e) => setCanteenName(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" /></div>
          <div><label className="block font-medium mb-1">Jam Operasional</label><input type="text" value={operatingHours} onChange={(e) => setOperatingHours(e.target.value)} className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" /></div>
          <div><label className="block font-medium mb-1">Batas Harian Maksimal Sekolah (Rp)</label><input type="number" value={maxDaily} onChange={(e) => setMaxDaily(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
          <div><label className="block font-medium mb-1">Minimal Top-Up (Rp)</label><input type="number" value={minTopup} onChange={(e) => setMinTopup(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
          <div><label className="block font-medium mb-1">Maksimal Top-Up (Rp)</label><input type="number" value={maxTopup} onChange={(e) => setMaxTopup(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
          <div><label className="block font-medium mb-1">Ambang Peringatan Saldo Rendah (Rp)</label><input type="number" value={lowThreshold} onChange={(e) => setLowThreshold(Number(e.target.value))} className="w-full px-3 py-2 tabular-nums border border-[#D9DCE2] rounded-lg" /></div>
          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input type="checkbox" checked={allowCashOffline} onChange={(e) => setAllowCashOffline(e.target.checked)} />
            <span>Izinkan pembayaran tunai saat koneksi offline</span>
          </label>
        </div>
        <button type="submit" className="px-5 py-2.5 bg-[#243B64] text-white font-semibold rounded-lg cursor-pointer">Simpan Pengaturan</button>
      </form>

      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Audit Log Aktivitas Kritis</div>
        <div className="divide-y divide-[#F2F3F5] max-h-80 overflow-y-auto text-xs">
          {auditLogs.length === 0 ? (
            <p className="py-8 text-center text-[#646A75]">Belum ada catatan audit.</p>
          ) : (
            auditLogs.map((a) => (
              <div key={a.id} className="px-5 py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-[#30343B]">{a.action} · <span className="text-[#646A75] font-normal">{a.summary}</span></p>
                  <p className="text-[11px] text-[#646A75] mt-0.5">{a.actorName || a.actorUid} ({a.actorRole || '—'})</p>
                </div>
                <span className="text-[11px] text-[#646A75] whitespace-nowrap">{formatDateTime(a.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function ArchitectureView() {
  const blocks = [
    {
      icon: Layers,
      title: '1. Arsitektur Sistem & Stack',
      body: 'Frontend React + TypeScript + Tailwind CSS (Navy/Cream/Gold, Montserrat/Poppins), backend Express.js untuk verifikasi token Firebase Admin, SSE streaming ESP32 RFID Gateway, dan integrasi opsional WhatsApp/Payment Gateway. Database utama Cloud Firestore dengan aturan keamanan Eight Pillars.',
    },
    {
      icon: Database,
      title: '2. Struktur Database & Immutable Ledger',
      body: 'Koleksi utama: users, students, rfid_cards, rfid_devices, wallets, wallet_transactions (immutable), topup_requests, product_categories, products, inventory_movements (immutable), sales, cashier_shifts, notifications, system_settings, dan audit_logs. Saldo siswa tersimpan di server, bukan di kartu fisik.',
    },
    {
      icon: Cpu,
      title: '3. Arsitektur Integrasi Hardware RFID',
      body: 'Pola adapter modular (RFIDHIDAdapter, RFIDSerialAdapter via Web Serial API, dan RFIDGatewayAdapter via SSE + HTTP POST ESP32) menghasilkan format seragam RFIDScanEvent { uid, deviceId, timestamp, source }. Dilengkapi cooldown anti-double-scan, toleransi timestamp 120 detik, nonce anti-replay, dan verifikasi HMAC-SHA256.',
    },
    {
      icon: ShieldCheck,
      title: '4. Alur Transaksi Atomik & Keamanan',
      body: 'Pembayaran POS berjalan di dalam Firestore runTransaction: harga selalu dihitung ulang dari master produk, memeriksa status kartu/siswa, saldo tidak negatif, batas belanja harian/per-transaksi, kategori terlarang orang tua, lalu memotong saldo, mengurangi stok, menulis wallet ledger, mutasi stok, dan struk secara bersamaan.',
    },
  ];

  const matrix = [
    ['Modul / Hak Akses', 'Super Admin', 'Admin Kantin', 'Kasir', 'Gudang', 'Bendahara', 'Siswa', 'Orang Tua'],
    ['POS & Checkout RFID', 'Ya', 'Ya', 'Ya', '—', '—', '—', '—'],
    ['Kelola Kartu RFID', 'Ya', 'Ya', 'Lihat', '—', '—', 'Lihat', 'Blokir'],
    ['Top-Up Saldo', 'Ya', 'Ya', 'Ya', '—', 'Lihat', '—', 'Ajukan'],
    ['Produk & Stok', 'Ya', 'Ya', '—', 'Ya', 'Lihat', 'Lihat', '—'],
    ['Refund Transaksi', 'Ya', 'Ya', '—', '—', 'Lihat', '—', '—'],
    ['Laporan & Audit', 'Ya', 'Ya', '—', '—', 'Ya', '—', 'Anak'],
  ];

  return (
    <div className="space-y-6 max-w-[1280px] mx-auto">
      <div>
        <h2 className="font-display text-xl font-semibold text-[#243B64]">Arsitektur Sistem & Matriks Keamanan</h2>
        <p className="text-xs text-[#646A75] mt-0.5">Dokumentasi teknis SIMKANTIN Digital — SD Islam Al Ikhlas.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {blocks.map((b) => {
          const Icon = b.icon;
          return (
            <div key={b.title} className="bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-2">
              <div className="flex items-center gap-2.5 text-[#243B64]">
                <Icon className="w-4 h-4 text-[#C6A66B]" />
                <h3 className="text-sm font-semibold">{b.title}</h3>
              </div>
              <p className="text-xs text-[#646A75] leading-relaxed">{b.body}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Matriks Hak Akses (RBAC 7 Peran)</div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="bg-[#FAF9F6] border-b border-[#F2F3F5] text-[11px] text-[#646A75]">
              {matrix[0].map((h) => <th key={h} className="py-2.5 px-4 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5]">
            {matrix.slice(1).map((row) => (
              <tr key={row[0]}>
                {row.map((cell, idx) => (
                  <td key={idx} className={`py-2.5 px-4 whitespace-nowrap ${idx === 0 ? 'font-medium text-[#30343B]' : cell === 'Ya' ? 'text-[#243B64] font-semibold' : 'text-[#646A75]'}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { Plus, ArrowUpCircle, Lock, Unlock, Search, CheckCircle2, XCircle, Edit3 } from 'lucide-react';
import {
  createStudentWithWallet,
  processWalletTopup,
  rejectTopupRequest,
  updateStudentProfile,
  updateWalletFreeze,
} from '../../services/firestoreService';
import { formatDateTime, formatRupiah, sanitizeId } from '../../lib/format';
import type {
  Student,
  SystemSettings,
  TopupRequest,
  UserProfile,
  Wallet,
  WalletTransaction,
} from '../../types/simkantin';
import { Modal, StatusText, useToast } from '../ui/Primitives';

export function StudentsView({
  profile,
  students,
  wallets,
  onRefresh,
}: {
  profile: UserProfile;
  students: Student[];
  wallets: Wallet[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [nis, setNis] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('5A');
  const [gender, setGender] = useState<'L' | 'P'>('L');
  const [dailyLimit, setDailyLimit] = useState(25000);
  const [initialBalance, setInitialBalance] = useState(0);
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE' | 'GRADUATED'>('ACTIVE');
  const [saving, setSaving] = useState(false);

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.studentId, w])), [wallets]);

  const filtered = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return s.fullName.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q) || s.className.toLowerCase().includes(q);
  });

  const openCreate = () => {
    setEditingStudent(null);
    setNis('');
    setFullName('');
    setClassName('5A');
    setGender('L');
    setDailyLimit(25000);
    setInitialBalance(0);
    setStatus('ACTIVE');
    setOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditingStudent(s);
    setNis(s.nis);
    setFullName(s.fullName);
    setClassName(s.className);
    setGender(s.gender || 'L');
    setDailyLimit(s.dailySpendingLimit || 25000);
    setStatus(s.status);
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingStudent) {
        await updateStudentProfile({
          actor: profile,
          studentId: editingStudent.id,
          nis,
          fullName,
          className,
          gender,
          dailySpendingLimit: dailyLimit,
          status,
        });
        pushToast('success', 'Data siswa diperbarui', `${fullName} (${className})`);
      } else {
        await createStudentWithWallet({
          actor: profile,
          nis,
          fullName,
          className,
          gender,
          dailySpendingLimit: dailyLimit,
          initialBalance,
        });
        pushToast('success', 'Siswa dan Wallet dibuat', `${fullName} (${className})`);
      }
      setOpen(false);
      await onRefresh();
    } catch (err) {
      pushToast('error', editingStudent ? 'Gagal memperbarui siswa' : 'Gagal menambah siswa', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">Data Siswa & Akun Kantin</h2>
          <p className="text-xs text-[#646A75] mt-0.5">Setiap siswa otomatis memiliki dompet digital internal (student wallet) di server.</p>
        </div>
        {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
          <button type="button" onClick={openCreate} className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Tambah Siswa</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#646A75] absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, NIS, atau kelas..." className="w-full pl-9 pr-3 py-2 text-xs border border-[#D9DCE2] rounded-lg" />
        </div>
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
              <th className="py-3 px-4">NIS</th>
              <th className="py-3 px-4">Nama Lengkap</th>
              <th className="py-3 px-4">Kelas</th>
              <th className="py-3 px-4">Kartu RFID</th>
              <th className="py-3 px-4 text-right">Batas Harian</th>
              <th className="py-3 px-4 text-right">Saldo Wallet</th>
              <th className="py-3 px-4">Status</th>
              {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
                <th className="py-3 px-4 text-right">Aksi</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5] text-xs">
            {filtered.length === 0 ? (
              <tr><td colSpan={8} className="py-10 text-center text-[#646A75]">Belum ada data siswa. Tambahkan siswa pertama Anda.</td></tr>
            ) : (
              filtered.map((s) => {
                const w = walletMap.get(s.id);
                return (
                  <tr key={s.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 font-mono text-[#243B64]">{s.nis}</td>
                    <td className="py-3 px-4 font-medium text-[#30343B]">{s.fullName}</td>
                    <td className="py-3 px-4 text-[#646A75]">{s.className}</td>
                    <td className="py-3 px-4 font-mono text-[#646A75]">{s.activeCardUidMasked || 'Belum terdaftar'}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#646A75]">{formatRupiah(s.dailySpendingLimit)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#243B64]">{formatRupiah(w?.balance || 0)}</td>
                    <td className="py-3 px-4"><StatusText label={s.status === 'ACTIVE' ? 'Aktif' : s.status} tone={s.status === 'ACTIVE' ? 'navy' : 'crimson'} /></td>
                    {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#243B64] hover:bg-[#F5F0E6] rounded-md cursor-pointer"
                          title="Edit siswa"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={open}
        title={editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
        subtitle={editingStudent ? 'Perubahan nama dan batas harian akan disinkronkan otomatis ke wallet siswa.' : 'Membuat profil siswa sekaligus wallet digital internal.'}
        onClose={() => setOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">NIS</label>
              <input type="text" required value={nis} onChange={(e) => setNis(e.target.value)} placeholder="2026001" className="w-full px-3 py-2.5 text-sm font-mono border border-[#D9DCE2] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">Kelas</label>
              <input type="text" required value={className} onChange={(e) => setClassName(e.target.value)} placeholder="5A" className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1">Nama Lengkap Siswa</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nama Lengkap Siswa" className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">Jenis Kelamin</label>
              <select value={gender} onChange={(e) => setGender(e.target.value as 'L' | 'P')} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">Batas Harian (Rp)</label>
              <input type="number" min={0} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} className="w-full px-3 py-2.5 text-sm tabular-nums border border-[#D9DCE2] rounded-lg" />
            </div>
          </div>
          {editingStudent ? (
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">Status Akun Siswa</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'INACTIVE' | 'GRADUATED')} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
                <option value="ACTIVE">Aktif</option>
                <option value="INACTIVE">Tidak Aktif</option>
                <option value="GRADUATED">Lulus</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">Saldo Awal (opsional, dicatat di ledger TOP_UP)</label>
              <input type="number" min={0} value={initialBalance} onChange={(e) => setInitialBalance(Number(e.target.value))} className="w-full px-3 py-2.5 text-sm tabular-nums border border-[#D9DCE2] rounded-lg" />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-xs text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">Batal</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer disabled:opacity-60">
              {saving ? 'Menyimpan...' : editingStudent ? 'Simpan Perubahan' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function WalletsView({
  profile,
  wallets,
  walletTx,
  onRefresh,
}: {
  profile: UserProfile;
  wallets: Wallet[];
  walletTx: WalletTransaction[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [selectedStudentId, setSelectedStudentId] = useState<string>('ALL');

  const totalBalance = wallets.reduce((a, b) => a + b.balance, 0);
  const filteredTx = walletTx.filter((t) => selectedStudentId === 'ALL' || t.studentId === selectedStudentId);

  const toggleFreeze = async (w: Wallet) => {
    const next = w.status === 'ACTIVE' ? 'FROZEN' : 'ACTIVE';
    try {
      await updateWalletFreeze(w.walletId, next);
      pushToast('success', next === 'FROZEN' ? 'Wallet dibekukan' : 'Wallet diaktifkan kembali', w.studentName);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal mengubah status wallet', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="bg-white border border-[#EAE2D3] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#646A75]">Total Saldo Kewajiban Siswa (Belum Dibelanjakan)</p>
          <p className="text-2xl font-display font-semibold text-[#243B64] tabular-nums mt-1">{formatRupiah(totalBalance)}</p>
        </div>
        <div className="flex items-center gap-6 text-xs">
          <div><p className="text-[#646A75]">Wallet Aktif</p><p className="font-semibold text-[#243B64] tabular-nums">{wallets.filter((w) => w.status === 'ACTIVE').length}</p></div>
          <div><p className="text-[#646A75]">Dibekukan / Blokir</p><p className="font-semibold text-[#A63A3A] tabular-nums">{wallets.filter((w) => w.status !== 'ACTIVE').length}</p></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Daftar Wallet Siswa</div>
          <div className="divide-y divide-[#F2F3F5] max-h-[500px] overflow-y-auto">
            {wallets.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#646A75]">Belum ada wallet siswa.</p>
            ) : (
              wallets.map((w) => (
                <div
                  key={w.walletId}
                  onClick={() => setSelectedStudentId(w.studentId)}
                  className={`px-4 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors ${selectedStudentId === w.studentId ? 'bg-[#F5F0E6]' : 'hover:bg-[#FAF9F6]'}`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#30343B] truncate">{w.studentName || w.studentId}</p>
                    <p className="text-[11px] text-[#646A75] tabular-nums">Batas harian {formatRupiah(w.dailySpendingLimit)}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-xs font-display font-semibold text-[#243B64] tabular-nums">{formatRupiah(w.balance)}</p>
                      <StatusText label={w.status} tone={w.status === 'ACTIVE' ? 'navy' : 'crimson'} />
                    </div>
                    {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleFreeze(w);
                        }}
                        title={w.status === 'ACTIVE' ? 'Bekukan Wallet' : 'Aktifkan Wallet'}
                        className="p-1.5 text-[#646A75] hover:text-[#243B64] hover:bg-white rounded-md cursor-pointer"
                      >
                        {w.status === 'ACTIVE' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#F2F3F5] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#243B64]">Ledger Transaksi Immutable</h3>
            {selectedStudentId !== 'ALL' && (
              <button type="button" onClick={() => setSelectedStudentId('ALL')} className="text-xs text-[#A6864C] hover:underline cursor-pointer">
                Tampilkan Semua
              </button>
            )}
          </div>
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
                  <th className="py-2.5 px-4">Waktu / Tipe</th>
                  <th className="py-2.5 px-4">Siswa & Keterangan</th>
                  <th className="py-2.5 px-4 text-right">Nominal</th>
                  <th className="py-2.5 px-4 text-right">Saldo Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-xs">
                {filteredTx.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-[#646A75]">Belum ada histori ledger wallet.</td></tr>
                ) : (
                  filteredTx.map((t) => {
                    const isCredit = t.type === 'TOP_UP' || t.type === 'REFUND';
                    return (
                      <tr key={t.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <StatusText label={t.type} tone={isCredit ? 'gold' : 'navy'} />
                          <p className="text-[10px] text-[#646A75]">{formatDateTime(t.createdAt)}</p>
                        </td>
                        <td className="py-2.5 px-4">
                          <p className="font-medium text-[#30343B]">{t.studentName || t.studentId}</p>
                          <p className="text-[11px] text-[#646A75]">{t.description || t.referenceId}</p>
                        </td>
                        <td className={`py-2.5 px-4 text-right tabular-nums font-semibold ${isCredit ? 'text-[#A6864C]' : 'text-[#243B64]'}`}>
                          {isCredit ? '+' : '−'}{formatRupiah(t.amount)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-[#30343B]">{formatRupiah(t.balanceAfter)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TopupView({
  profile,
  students,
  wallets,
  topupRequests,
  settings,
  onRefresh,
}: {
  profile: UserProfile;
  students: Student[];
  wallets: Wallet[];
  topupRequests: TopupRequest[];
  settings: SystemSettings | null;
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [studentId, setStudentId] = useState('');
  const [amount, setAmount] = useState(20000);
  const [desc, setDesc] = useState('Top-up tunai melalui kasir');
  const [submitting, setSubmitting] = useState(false);

  const presets = settings?.topupPresets || [10000, 20000, 50000, 100000];
  const minAmt = settings?.minTopupAmount || 10000;
  const maxAmt = settings?.maxTopupAmount || 500000;
  const selectedWallet = wallets.find((w) => w.studentId === studentId);

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    if (amount < minAmt || amount > maxAmt) {
      pushToast('error', 'Nominal di luar kebijakan', `Nominal harus antara ${formatRupiah(minAmt)} dan ${formatRupiah(maxAmt)}.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await processWalletTopup({
        actor: profile,
        studentId,
        amount,
        description: desc,
        idempotencyKey: sanitizeId('TOP'),
      });
      pushToast('success', 'Top-up berhasil!', `Saldo naik dari ${formatRupiah(res.balanceBefore)} ke ${formatRupiah(res.balanceAfter)}.`);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Top-up gagal', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveReq = async (req: TopupRequest) => {
    try {
      await processWalletTopup({
        actor: profile,
        studentId: req.studentId,
        amount: req.amount,
        description: `Verifikasi transfer orang tua (${req.proofNote || req.id})`,
        idempotencyKey: sanitizeId('APR'),
        topupRequestId: req.id,
      });
      pushToast('success', 'Permintaan disetujui', `${req.studentName} +${formatRupiah(req.amount)}`);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal menyetujui top-up', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-[1300px] mx-auto">
      <div className="lg:col-span-5 bg-white border border-[#EAE2D3] rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#243B64] flex items-center gap-2">
            <ArrowUpCircle className="w-5 h-5 text-[#C6A66B]" />
            <span>Top-Up Saldo via Kasir</span>
          </h2>
          <p className="text-xs text-[#646A75] mt-1">Setiap penambahan saldo dicatat otomatis pada immutable wallet ledger.</p>
        </div>

        <form onSubmit={handleTopup} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1">Pilih Siswa</label>
            <select required value={studentId} onChange={(e) => setStudentId(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
              <option value="">-- Pilih Siswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.nis} · {s.className})</option>
              ))}
            </select>
          </div>

          {selectedWallet && (
            <div className="p-3 rounded-lg bg-[#F5F0E6] border border-[#EAE2D3] flex justify-between text-xs">
              <span className="text-[#646A75]">Saldo Saat Ini</span>
              <span className="font-display font-semibold text-[#243B64] tabular-nums">{formatRupiah(selectedWallet.balance)}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1.5">Pilih Nominal Cepat</label>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setAmount(p)}
                  className={`py-2 text-xs font-semibold tabular-nums rounded-lg border transition-colors cursor-pointer ${
                    amount === p ? 'bg-[#243B64] text-white border-[#243B64]' : 'bg-white text-[#243B64] border-[#D9DCE2] hover:bg-[#F5F0E6]'
                  }`}
                >
                  {formatRupiah(p)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1">Nominal Top-Up (Rp)</label>
            <input type="number" required min={minAmt} max={maxAmt} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full px-3 py-2.5 text-sm font-semibold tabular-nums border border-[#D9DCE2] rounded-lg" />
            <p className="text-[11px] text-[#646A75] mt-1">Batas kebijakan: {formatRupiah(minAmt)} – {formatRupiah(maxAmt)}</p>
          </div>

          <input type="text" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Keterangan top-up" className="w-full px-3 py-2 text-xs border border-[#D9DCE2] rounded-lg" />

          <button type="submit" disabled={submitting || !studentId} className="w-full py-3 bg-[#243B64] hover:bg-[#1B2D4D] disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer">
            {submitting ? 'Memproses...' : `Proses Top-Up · ${formatRupiah(amount)}`}
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white border border-[#EAE2D3] rounded-xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-[#F2F3F5]">
          <h3 className="text-sm font-semibold text-[#243B64]">Antrean Verifikasi Transfer Orang Tua</h3>
          <p className="text-[11px] text-[#646A75]">Periksa bukti transfer manual sebelum menyetujui penambahan saldo.</p>
        </div>
        <div className="divide-y divide-[#F2F3F5] flex-1">
          {topupRequests.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#646A75]">Belum ada permintaan top-up manual dari orang tua.</p>
          ) : (
            topupRequests.map((req) => (
              <div key={req.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#30343B]">{req.studentName || req.studentId} · <span className="text-[#243B64] tabular-nums">{formatRupiah(req.amount)}</span></p>
                  <p className="text-[11px] text-[#646A75]">Dari: {req.parentName || req.parentUid} · {req.proofNote || 'Tanpa catatan'} · {formatDateTime(req.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {req.status === 'PENDING' && (profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') ? (
                    <>
                      <button type="button" onClick={() => void handleApproveReq(req)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer">
                        <CheckCircle2 className="w-3.5 h-3.5" />Setujui
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await rejectTopupRequest(profile, req);
                          pushToast('info', 'Permintaan ditolak');
                          await onRefresh();
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#A63A3A] border border-[#A63A3A]/30 rounded-lg cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />Tolak
                      </button>
                    </>
                  ) : (
                    <StatusText label={req.status} tone={req.status === 'APPROVED' ? 'navy' : req.status === 'REJECTED' ? 'crimson' : 'gold'} />
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

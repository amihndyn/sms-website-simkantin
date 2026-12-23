import React, { useMemo, useState } from 'react';
import { Search, RotateCcw, Clock, Download } from 'lucide-react';
import { closeCashierShift, openCashierShift, processSaleRefund } from '../../services/firestoreService';
import { exportToCsv, formatDateTime, formatRupiah } from '../../lib/format';
import type { CashierShift, Sale, UserProfile } from '../../types/simkantin';
import { Modal, StatusText, useToast } from '../ui/Primitives';

export function TransactionsView({
  profile,
  sales,
  onRefresh,
}: {
  profile: UserProfile;
  sales: Sale[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [refundTarget, setRefundTarget] = useState<Sale | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [processing, setProcessing] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (methodFilter !== 'ALL' && s.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        s.receiptNumber.toLowerCase().includes(q) ||
        (s.studentName || '').toLowerCase().includes(q) ||
        (s.cashierName || '').toLowerCase().includes(q)
      );
    });
  }, [sales, search, statusFilter, methodFilter]);

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTarget) return;
    setProcessing(true);
    try {
      await processSaleRefund({ actor: profile, sale: refundTarget, reason: refundReason.trim() || 'Refund petugas' });
      pushToast('success', 'Refund berhasil diproses', `${refundTarget.receiptNumber} dikembalikan melalui transaksi pembalik.`);
      setRefundTarget(null);
      setRefundReason('');
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Refund gagal', err instanceof Error ? err.message : undefined);
    } finally {
      setProcessing(false);
    }
  };

  const handleExport = () => {
    exportToCsv(
      'riwayat-transaksi-simkantin.csv',
      ['No Transaksi', 'Waktu', 'Siswa', 'Kelas', 'Kasir', 'Metode', 'Total', 'Status'],
      filtered.map((s) => [
        s.receiptNumber,
        formatDateTime(s.createdAt),
        s.studentName || 'Tunai',
        s.studentClass || '-',
        s.cashierName || '-',
        s.paymentMethod,
        s.total,
        s.status,
      ])
    );
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">Riwayat Transaksi Kantin</h2>
          <p className="text-xs text-[#646A75] mt-0.5">Koreksi dilakukan melalui transaksi Refund pembalik, tidak pernah menghapus transaksi lama.</p>
        </div>
        <button type="button" onClick={handleExport} className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#D9DCE2] text-[#243B64] rounded-lg cursor-pointer">
          <Download className="w-3.5 h-3.5" />
          <span>Ekspor CSV</span>
        </button>
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#646A75] absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor struk, siswa, atau kasir..." className="w-full pl-9 pr-3 py-2 text-xs border border-[#D9DCE2] rounded-lg" />
        </div>
        <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className="px-3 py-2 text-xs border border-[#D9DCE2] rounded-lg bg-white">
          <option value="ALL">Semua Metode</option>
          <option value="WALLET_RFID">Wallet RFID</option>
          <option value="CASH">Tunai</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-xs border border-[#D9DCE2] rounded-lg bg-white">
          <option value="ALL">Semua Status</option>
          <option value="COMPLETED">Berhasil</option>
          <option value="REFUNDED">Refund</option>
        </select>
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
              <th className="py-3 px-4">No. Struk & Waktu</th>
              <th className="py-3 px-4">Siswa / Pembeli</th>
              <th className="py-3 px-4">Produk</th>
              <th className="py-3 px-4">Metode</th>
              <th className="py-3 px-4 text-right">Total</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5] text-xs">
            {filtered.length === 0 ? (
              <tr><td colSpan={7} className="py-10 text-center text-[#646A75]">Tidak ada transaksi ditemukan.</td></tr>
            ) : (
              filtered.map((s) => (
                <tr key={s.id} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-mono text-[#243B64] font-medium">{s.receiptNumber}</p>
                    <p className="text-[10px] text-[#646A75]">{formatDateTime(s.createdAt)}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#30343B]">{s.studentName || 'Pembeli Tunai'}</p>
                    <p className="text-[10px] text-[#646A75]">Kasir: {s.cashierName || '—'}</p>
                  </td>
                  <td className="py-3 px-4 text-[#646A75] max-w-[220px] truncate">
                    {(s.items || []).map((i) => `${i.name} (${i.quantity})`).join(', ') || '—'}
                  </td>
                  <td className="py-3 px-4 text-[#646A75] whitespace-nowrap">{s.paymentMethod === 'WALLET_RFID' ? 'Wallet RFID' : 'Tunai'}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#243B64]">{formatRupiah(s.total)}</td>
                  <td className="py-3 px-4">
                    <StatusText label={s.status === 'COMPLETED' ? 'Berhasil' : 'Refund'} tone={s.status === 'COMPLETED' ? 'navy' : 'gold'} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {s.status === 'COMPLETED' && (profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
                      <button type="button" onClick={() => setRefundTarget(s)} className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A63A3A] hover:underline cursor-pointer">
                        <RotateCcw className="w-3 h-3" />Refund
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal open={Boolean(refundTarget)} title="Proses Refund Transaksi" subtitle="Saldo siswa dan stok produk akan dikembalikan melalui entri ledger pembalik." onClose={() => setRefundTarget(null)}>
        {refundTarget && (
          <form onSubmit={handleRefund} className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[#F5F0E6] border border-[#EAE2D3]">
              <p className="font-mono font-semibold text-[#243B64]">{refundTarget.receiptNumber}</p>
              <p className="text-[#646A75] mt-0.5">{refundTarget.studentName || 'Tunai'} · {formatRupiah(refundTarget.total)}</p>
            </div>
            <div>
              <label className="block font-medium mb-1">Alasan Refund</label>
              <input type="text" required value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Contoh: Salah input produk / pesanan batal" className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefundTarget(null)} className="px-4 py-2 text-[#646A75] rounded-lg cursor-pointer">Batal</button>
              <button type="submit" disabled={processing} className="px-5 py-2 font-semibold bg-[#A63A3A] text-white rounded-lg cursor-pointer disabled:opacity-60">
                {processing ? 'Memproses...' : 'Konfirmasi Refund'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function ShiftsView({
  profile,
  shifts,
  sales,
  activeShift,
  onRefresh,
}: {
  profile: UserProfile;
  shifts: CashierShift[];
  sales: Sale[];
  activeShift: CashierShift | null;
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [openingCash, setOpeningCash] = useState(100000);
  const [closingCash, setClosingCash] = useState(100000);
  const [notes, setNotes] = useState('');

  const activeStats = useMemo(() => {
    if (!activeShift) return { tx: 0, wallet: 0, cash: 0, expected: 0 };
    const shiftSales = sales.filter((s) => s.shiftId === activeShift.id && s.status === 'COMPLETED');
    const wallet = shiftSales.filter((s) => s.paymentMethod === 'WALLET_RFID').reduce((a, b) => a + b.total, 0);
    const cash = shiftSales.filter((s) => s.paymentMethod === 'CASH').reduce((a, b) => a + b.total, 0);
    return { tx: shiftSales.length, wallet, cash, expected: activeShift.openingCash + cash };
  }, [activeShift, sales]);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await openCashierShift(profile, 'POS-UTAMA', openingCash);
      pushToast('success', 'Shift kasir dibuka');
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal membuka shift', err instanceof Error ? err.message : undefined);
    }
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    try {
      await closeCashierShift({
        shift: activeShift,
        closingCash,
        expectedCash: activeStats.expected,
        totalTransactions: activeStats.tx,
        totalWalletSales: activeStats.wallet,
        totalCashSales: activeStats.cash,
        notes,
      });
      pushToast('success', 'Shift kasir ditutup', `Selisih kas: ${formatRupiah(closingCash - activeStats.expected)}`);
      setNotes('');
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal menutup shift', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto">
      <div className="bg-white border border-[#EAE2D3] rounded-xl p-6">
        <h2 className="font-display text-lg font-semibold text-[#243B64] flex items-center gap-2 mb-4">
          <Clock className="w-5 h-5 text-[#C6A66B]" />
          <span>{activeShift ? 'Shift Kasir Sedang Berlangsung' : 'Buka Shift Kasir Baru'}</span>
        </h2>

        {!activeShift ? (
          <form onSubmit={handleOpen} className="flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-[#30343B] mb-1">Modal Kas Awal (Rp)</label>
              <input type="number" min={0} value={openingCash} onChange={(e) => setOpeningCash(Number(e.target.value))} className="w-full px-3 py-2.5 text-sm tabular-nums border border-[#D9DCE2] rounded-lg" />
            </div>
            <button type="submit" className="px-5 py-2.5 text-sm font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer">
              Buka Shift
            </button>
          </form>
        ) : (
          <form onSubmit={handleClose} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg bg-[#F5F0E6] border border-[#EAE2D3] text-xs">
              <div><p className="text-[#646A75]">Kas Awal</p><p className="font-semibold text-[#243B64] tabular-nums">{formatRupiah(activeShift.openingCash)}</p></div>
              <div><p className="text-[#646A75]">Penjualan Wallet</p><p className="font-semibold text-[#243B64] tabular-nums">{formatRupiah(activeStats.wallet)}</p></div>
              <div><p className="text-[#646A75]">Penjualan Tunai</p><p className="font-semibold text-[#243B64] tabular-nums">{formatRupiah(activeStats.cash)}</p></div>
              <div><p className="text-[#646A75]">Kas Seharusnya</p><p className="font-semibold text-[#A6864C] tabular-nums">{formatRupiah(activeStats.expected)}</p></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Kas Akhir Dihitung (Rp)</label>
                <input type="number" min={0} value={closingCash} onChange={(e) => setClosingCash(Number(e.target.value))} className="w-full px-3 py-2 text-sm tabular-nums border border-[#D9DCE2] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Catatan Tutup Shift</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Kondisi kas & serah terima" className="w-full px-3 py-2 text-sm border border-[#D9DCE2] rounded-lg" />
              </div>
            </div>
            <button type="submit" className="px-5 py-2.5 text-xs font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer">
              Tutup Shift & Simpan Rekonsiliasi
            </button>
          </form>
        )}
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Riwayat Shift Kasir</div>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
              <th className="py-2.5 px-4">Kasir</th>
              <th className="py-2.5 px-4">Mulai / Selesai</th>
              <th className="py-2.5 px-4 text-right">Wallet</th>
              <th className="py-2.5 px-4 text-right">Tunai</th>
              <th className="py-2.5 px-4 text-right">Selisih Kas</th>
              <th className="py-2.5 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5] text-xs">
            {shifts.length === 0 ? (
              <tr><td colSpan={6} className="py-8 text-center text-[#646A75]">Belum ada riwayat shift.</td></tr>
            ) : (
              shifts.map((sh) => (
                <tr key={sh.id} className="hover:bg-[#FAF9F6]">
                  <td className="py-2.5 px-4 font-medium text-[#30343B]">{sh.cashierName}</td>
                  <td className="py-2.5 px-4 text-[#646A75]">{formatDateTime(sh.startedAt)} → {sh.endedAt ? formatDateTime(sh.endedAt) : 'Aktif'}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{formatRupiah(sh.totalWalletSales || 0)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{formatRupiah(sh.totalCashSales || 0)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums font-medium">{sh.status === 'CLOSED' ? formatRupiah(sh.cashVariance || 0) : '—'}</td>
                  <td className="py-2.5 px-4"><StatusText label={sh.status} tone={sh.status === 'OPEN' ? 'gold' : 'navy'} /></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

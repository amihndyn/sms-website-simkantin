import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ArrowRight, RefreshCw, Sparkles, ShoppingCart } from 'lucide-react';
import type {
  AppRoute,
  Product,
  ProductCategory,
  Sale,
  Student,
  UserProfile,
  Wallet,
  WalletTransaction,
} from '../../types/simkantin';
import { formatDateTime, formatRupiah, toJsDate, todayKey } from '../../lib/format';
import { seedInitialSchoolCatalog } from '../../services/firestoreService';
import { StatusText, useToast } from '../ui/Primitives';

// Strictly Navy, Gold, Steel Blue, Charcoal, Slate — NO GREEN!
const CHART_COLORS = ['#243B64', '#C6A66B', '#46688F', '#30343B', '#8E98A8'];

export function DashboardView({
  profile,
  students,
  wallets,
  products,
  categories,
  sales,
  walletTx,
  onNavigate,
  onRefresh,
  loading,
}: {
  profile: UserProfile;
  students: Student[];
  wallets: Wallet[];
  products: Product[];
  categories: ProductCategory[];
  sales: Sale[];
  walletTx: WalletTransaction[];
  onNavigate: (r: AppRoute) => void;
  onRefresh: () => Promise<void>;
  loading: boolean;
}) {
  const { pushToast } = useToast();
  const [seeding, setSeeding] = useState(false);

  const today = todayKey();
  const stats = useMemo(() => {
    const todaySales = sales.filter((s) => {
      const d = toJsDate(s.createdAt);
      if (!d) return false;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return key === today && s.status === 'COMPLETED';
    });
    const todayTopups = walletTx.filter((t) => {
      const d = toJsDate(t.createdAt);
      if (!d) return false;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return key === today && t.type === 'TOP_UP';
    });

    return {
      txToday: todaySales.length,
      salesToday: todaySales.reduce((acc, s) => acc + s.total, 0),
      totalWalletLiability: wallets.reduce((acc, w) => acc + w.balance, 0),
      topupToday: todayTopups.reduce((acc, t) => acc + t.amount, 0),
      activeProducts: products.filter((p) => p.active).length,
      lowStockProducts: products.filter((p) => p.active && p.stock <= p.minStock).length,
      activeStudents: students.filter((s) => s.status === 'ACTIVE').length,
      completedTxTotal: sales.filter((s) => s.status === 'COMPLETED').length,
    };
  }, [sales, walletTx, wallets, products, students, today]);

  // Daily Sales Trend (Last 7 days)
  const dailyTrend = useMemo(() => {
    const map = new Map<string, { label: string; penjualan: number; topup: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
      map.set(k, { label, penjualan: 0, topup: 0 });
    }
    for (const s of sales) {
      if (s.status !== 'COMPLETED') continue;
      const d = toJsDate(s.createdAt);
      if (!d) continue;
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const row = map.get(k);
      if (row) row.penjualan += s.total;
    }
    for (const t of walletTx) {
      if (t.type !== 'TOP_UP') continue;
      const d = toJsDate(t.createdAt);
      if (!d) continue;
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const row = map.get(k);
      if (row) row.topup += t.amount;
    }
    return Array.from(map.values());
  }, [sales, walletTx]);

  // Top Selling Products
  const topProducts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sales) {
      if (s.status !== 'COMPLETED') continue;
      for (const item of s.items || []) {
        map.set(item.name, (map.get(item.name) || 0) + item.quantity);
      }
    }
    return Array.from(map.entries())
      .map(([name, qty]) => ({ name: name.length > 16 ? name.slice(0, 16) + '…' : name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [sales]);

  // Sales by Category
  const categorySales = useMemo(() => {
    const catNameMap = new Map(categories.map((c) => [c.id, c.name]));
    const map = new Map<string, number>();
    for (const s of sales) {
      if (s.status !== 'COMPLETED') continue;
      for (const item of s.items || []) {
        const label = catNameMap.get(item.categoryId) || 'Lainnya';
        map.set(label, (map.get(label) || 0) + item.subtotal);
      }
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [sales, categories]);

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedInitialSchoolCatalog(profile);
      await onRefresh();
      pushToast('success', 'Katalog awal berhasil dibuat', '5 produk, kategori, perangkat reader utama, dan pengaturan kantin telah tersimpan di Firestore.');
    } catch (err) {
      pushToast('error', 'Gagal memuat katalog awal', err instanceof Error ? err.message : undefined);
    } finally {
      setSeeding(false);
    }
  };

  const kpis = [
    { label: 'Transaksi Hari Ini', value: String(stats.txToday), sub: `${stats.completedTxTotal} total berhasil` },
    { label: 'Penjualan Hari Ini', value: formatRupiah(stats.salesToday), sub: 'Pendapatan kantin' },
    { label: 'Total Saldo Siswa', value: formatRupiah(stats.totalWalletLiability), sub: 'Kewajiban wallet tersimpan' },
    { label: 'Top-Up Hari Ini', value: formatRupiah(stats.topupToday), sub: 'Dana masuk wallet' },
    { label: 'Produk Aktif', value: String(stats.activeProducts), sub: 'Tersedia di katalog' },
    { label: 'Stok Menipis', value: String(stats.lowStockProducts), sub: 'Perlu restok segera', warn: stats.lowStockProducts > 0 },
    { label: 'Siswa Aktif', value: String(stats.activeStudents), sub: 'Terdaftar di sistem' },
    { label: 'Transaksi Berhasil', value: String(stats.completedTxTotal), sub: 'Status selesai' },
  ];

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">
            Ringkasan Kantin Digital
          </h2>
          <p className="text-xs text-[#646A75] mt-0.5">
            Data aktual tersinkronisasi dari Cloud Firestore · SD Islam Al Ikhlas
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#243B64] bg-white border border-[#D9DCE2] hover:bg-[#F2F3F5] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
          {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN' || profile.role === 'KASIR') && (
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white hover:bg-[#1B2D4D] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Buka POS Kasir</span>
            </button>
          )}
        </div>
      </div>

      {/* Explicit Admin Bootstrap CTA when Firestore is fresh */}
      {products.length === 0 && (profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
        <div className="bg-white border border-[#C6A66B] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F3ECDD] text-[#243B64] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#243B64]">Database Kantin Masih Kosong</h3>
              <p className="text-xs text-[#646A75] mt-0.5 max-w-xl">
                Klik tombol di samping untuk menginisialisasi 5 kategori, 5 menu kantin dengan foto studio, 1 perangkat reader utama, dan pengaturan awal ke Firestore.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedCatalog()}
            className="px-4 py-2 text-xs font-medium bg-[#C6A66B] text-[#1B2D4D] hover:bg-[#A6864C] hover:text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            {seeding ? 'Memuat...' : 'Muat Menu & Konfigurasi Awal'}
          </button>
        </div>
      )}

      {/* 8-Metric Clean Editorial Strip */}
      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-x divide-y divide-[#F2F3F5]">
        {kpis.map((k) => (
          <div key={k.label} className="p-5">
            <p className="text-xs font-medium text-[#646A75]">{k.label}</p>
            <p className={`mt-2 text-xl font-display font-semibold tabular-nums ${k.warn ? 'text-[#A63A3A]' : 'text-[#243B64]'}`}>
              {k.value}
            </p>
            <p className="text-[11px] text-[#646A75] mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-[#EAE2D3] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#243B64]">Tren Penjualan & Top-Up (7 Hari)</h3>
              <p className="text-[11px] text-[#646A75]">Perbandingan pendapatan kantin dan dana top-up wallet siswa</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#646A75]">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#243B64]" />Penjualan</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#C6A66B]" />Top-Up</span>
            </div>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F2F3F5" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#646A75' }} />
                <YAxis tick={{ fontSize: 11, fill: '#646A75' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val) => formatRupiah(Number(val ?? 0))} />
                <Area type="monotone" dataKey="penjualan" name="Penjualan" stroke="#243B64" fill="#243B64" fillOpacity={0.14} strokeWidth={2} />
                <Area type="monotone" dataKey="topup" name="Top-Up" stroke="#C6A66B" fill="#C6A66B" fillOpacity={0.16} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#EAE2D3] rounded-xl p-5 flex flex-col">
          <h3 className="text-sm font-semibold text-[#243B64]">Penjualan per Kategori</h3>
          <p className="text-[11px] text-[#646A75] mb-3">Kontribusi nilai penjualan per kelompok menu</p>
          {categorySales.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#646A75] min-h-[200px]">
              Belum ada data penjualan kategori.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categorySales} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={80} paddingAngle={2}>
                    {categorySales.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatRupiah(Number(v ?? 0))} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 space-y-1">
            {categorySales.slice(0, 4).map((c, idx) => (
              <div key={c.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[#30343B]">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                  {c.name}
                </span>
                <span className="tabular-nums font-medium text-[#243B64]">{formatRupiah(c.value)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Top Products & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-[#EAE2D3] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-[#243B64]">Produk Paling Laris</h3>
          <p className="text-[11px] text-[#646A75] mb-4">Jumlah porsi terjual dari transaksi selesai</p>
          {topProducts.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-xs text-[#646A75]">
              Belum ada produk terjual.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F2F3F5" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#646A75' }} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#30343B' }} width={110} />
                  <Tooltip />
                  <Bar dataKey="qty" name="Terjual" fill="#243B64" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-[#EAE2D3] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#F2F3F5] flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#243B64]">Aktivitas Transaksi Terbaru</h3>
              <p className="text-[11px] text-[#646A75]">Pembaruan langsung dari kasir kantin</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="flex items-center gap-1 text-xs font-medium text-[#243B64] hover:text-[#A6864C] transition-colors cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
                  <th className="py-2.5 px-4">No. Transaksi</th>
                  <th className="py-2.5 px-4">Siswa / Pembeli</th>
                  <th className="py-2.5 px-4">Kasir</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F3F5] text-xs">
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#646A75]">
                      Belum ada transaksi tercatat. Lakukan transaksi pertama melalui menu POS Kasir.
                    </td>
                  </tr>
                ) : (
                  sales.slice(0, 6).map((s) => (
                    <tr key={s.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-mono text-[11px] text-[#243B64] whitespace-nowrap">
                        {s.receiptNumber}
                        <span className="block text-[10px] font-sans text-[#646A75]">{formatDateTime(s.createdAt)}</span>
                      </td>
                      <td className="py-3 px-4 text-[#30343B]">
                        {s.studentName || 'Pembeli Tunai'}
                        {s.studentClass && <span className="text-[#646A75]"> · {s.studentClass}</span>}
                      </td>
                      <td className="py-3 px-4 text-[#646A75]">{s.cashierName || '—'}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#243B64]">{formatRupiah(s.total)}</td>
                      <td className="py-3 px-4">
                        <StatusText
                          label={s.status === 'COMPLETED' ? 'Berhasil' : s.status === 'REFUNDED' ? 'Refund' : 'Dibatalkan'}
                          tone={s.status === 'COMPLETED' ? 'navy' : s.status === 'REFUNDED' ? 'gold' : 'crimson'}
                        />
                      </td>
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

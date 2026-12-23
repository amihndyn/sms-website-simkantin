import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, query, where } from 'firebase/firestore';
import { Lock, ArrowUpCircle, Bell, ShieldAlert } from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  fetchPortalNotifications,
  markNotificationRead,
  submitTopupRequest,
  updateRfidCardStatus,
  updateStudentLimits,
} from '../../services/firestoreService';
import { formatDateTime, formatRupiah, todayKey } from '../../lib/format';
import type {
  AppNotification,
  Product,
  ProductCategory,
  RfidCard,
  Sale,
  Student,
  UserProfile,
  Wallet,
} from '../../types/simkantin';
import { EmptyState, SafeImage, StatusText, useToast } from '../ui/Primitives';

export function StudentPortalView({ profile }: { profile: UserProfile }) {
  const { pushToast } = useToast();
  const [student, setStudent] = useState<Student | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const prodSnap = await getDocs(query(collection(db, 'products'), where('active', '==', true), limit(24)));
        setProducts(prodSnap.docs.map((d) => d.data() as Product));
        setNotifications(await fetchPortalNotifications(profile.uid));
        if (!profile.studentId) return;
        const [sSnap, wSnap, saleSnap] = await Promise.all([
          getDoc(doc(db, 'students', profile.studentId)),
          getDoc(doc(db, 'wallets', profile.studentId)),
          getDocs(query(collection(db, 'sales'), where('studentId', '==', profile.studentId), limit(30))),
        ]);
        if (sSnap.exists()) setStudent(sSnap.data() as Student);
        if (wSnap.exists()) setWallet(wSnap.data() as Wallet);
        setSales(saleSnap.docs.map((d) => d.data() as Sale));
      } catch (err) {
        pushToast('error', 'Gagal memuat portal siswa', err instanceof Error ? err.message : undefined);
      }
    };
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.uid, profile.studentId]);

  if (!profile.studentId) {
    return (
      <div className="max-w-2xl mx-auto">
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title="Akun Belum Terhubung ke Data Siswa"
          description="Hubungi Admin Kantin atau Super Admin untuk menautkan akun email Anda ke NIS siswa SD Islam Al Ikhlas."
        />
      </div>
    );
  }

  const spentToday = wallet && wallet.lastSpentDate === todayKey() ? wallet.spentToday || 0 : 0;
  const limitToday = wallet?.dailySpendingLimit || student?.dailySpendingLimit || 0;
  const pct = limitToday > 0 ? Math.min(100, Math.round((spentToday / limitToday) * 100)) : 0;

  return (
    <div className="space-y-6 max-w-[1200px] mx-auto">
      <div className="bg-[#243B64] text-white rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2">
          <p className="text-xs text-[#C6A66B] font-medium">Portal Siswa · SD Islam Al Ikhlas</p>
          <h2 className="font-display text-2xl font-semibold mt-1">{student?.fullName || profile.displayName}</h2>
          <p className="text-xs text-[#F5F0E6]/80 mt-1">
            NIS: {student?.nis || '—'} · Kelas {student?.className || '—'} · Kartu RFID: <span className="font-mono">{student?.activeCardUidMasked || 'Belum terdaftar'}</span>
          </p>
        </div>
        <div className="md:text-right">
          <p className="text-xs text-[#F5F0E6]/75">Saldo Saat Ini</p>
          <p className="font-display text-3xl font-semibold tabular-nums text-[#C6A66B] mt-0.5">{formatRupiah(wallet?.balance || 0)}</p>
          <p className="text-[11px] text-[#F5F0E6]/75 mt-1">Batas harian terpakai: {formatRupiah(spentToday)} / {formatRupiah(limitToday)} ({pct}%)</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Riwayat Pembelian</div>
          <div className="divide-y divide-[#F2F3F5] text-xs">
            {sales.length === 0 ? (
              <p className="py-8 text-center text-[#646A75]">Belum ada transaksi pembelian.</p>
            ) : (
              sales.map((s) => (
                <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-[#30343B]">{(s.items || []).map((i) => `${i.name} (${i.quantity})`).join(', ') || s.receiptNumber}</p>
                    <p className="text-[11px] text-[#646A75]">{formatDateTime(s.createdAt)}</p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-[#243B64]">−{formatRupiah(s.total)}</p>
                    <p className="text-[10px] text-[#646A75]">Sisa {formatRupiah(s.balanceAfter || 0)}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#243B64] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#C6A66B]" />
            <span>Notifikasi Terbaru</span>
          </h3>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#646A75] py-4">Belum ada notifikasi.</p>
          ) : (
            notifications.slice(0, 5).map((n) => (
              <div key={n.id} className="p-3 rounded-lg bg-[#F5F0E6] text-xs">
                <p className="font-semibold text-[#243B64]">{n.title}</p>
                <p className="text-[#646A75] mt-0.5">{n.message}</p>
              </div>
            ))
          )}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-[#243B64] mb-3">Menu Kantin Tersedia</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {products.slice(0, 10).map((p) => (
            <div key={p.id} className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
              <div className="aspect-[4/3] bg-[#F5F0E6]"><SafeImage src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" /></div>
              <div className="p-3">
                <p className="text-xs font-semibold text-[#30343B] truncate">{p.name}</p>
                <p className="text-xs font-display font-semibold text-[#243B64] tabular-nums mt-0.5">{formatRupiah(p.price)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ParentPortalView({ profile }: { profile: UserProfile }) {
  const { pushToast } = useToast();
  const [children, setChildren] = useState<Student[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [card, setCard] = useState<RfidCard | null>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const [dailyLimit, setDailyLimit] = useState(25000);
  const [blockedCats, setBlockedCats] = useState<string[]>([]);
  const [topupAmount, setTopupAmount] = useState(50000);
  const [proofNote, setProofNote] = useState('');

  useEffect(() => {
    const loadChildren = async () => {
      try {
        const ids = profile.linkedStudentIds || [];
        const catSnap = await getDocs(query(collection(db, 'product_categories'), limit(30)));
        setCategories(catSnap.docs.map((d) => d.data() as ProductCategory));
        setNotifications(await fetchPortalNotifications(profile.uid));
        if (!ids.length) return;
        const list: Student[] = [];
        for (const id of ids) {
          const snap = await getDoc(doc(db, 'students', id));
          if (snap.exists()) list.push(snap.data() as Student);
        }
        setChildren(list);
        if (list[0]) setSelectedId(list[0].id);
      } catch (err) {
        pushToast('error', 'Gagal memuat data anak', err instanceof Error ? err.message : undefined);
      }
    };
    void loadChildren();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.uid]);

  useEffect(() => {
    if (!selectedId) return;
    const stu = children.find((c) => c.id === selectedId);
    if (stu) {
      setDailyLimit(stu.dailySpendingLimit || 25000);
      setBlockedCats(stu.blockedCategories || []);
    }
    const loadDetails = async () => {
      const [wSnap, sSnap] = await Promise.all([
        getDoc(doc(db, 'wallets', selectedId)),
        getDocs(query(collection(db, 'sales'), where('studentId', '==', selectedId), limit(30))),
      ]);
      setWallet(wSnap.exists() ? (wSnap.data() as Wallet) : null);
      setSales(sSnap.docs.map((d) => d.data() as Sale));
      if (stu?.activeCardId) {
        const cSnap = await getDoc(doc(db, 'rfid_cards', stu.activeCardId));
        setCard(cSnap.exists() ? (cSnap.data() as RfidCard) : null);
      } else {
        setCard(null);
      }
    };
    void loadDetails();
  }, [selectedId, children]);

  const activeChild = children.find((c) => c.id === selectedId);

  if (!children.length) {
    return (
      <div className="max-w-2xl mx-auto">
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title="Belum Ada Data Anak Terverifikasi"
          description="Minta Admin Kantin atau Super Admin SD Islam Al Ikhlas menautkan akun orang tua Anda dengan data siswa anak Anda."
        />
      </div>
    );
  }

  const handleSaveLimits = async () => {
    if (!activeChild) return;
    try {
      await updateStudentLimits({
        studentId: activeChild.id,
        dailySpendingLimit: dailyLimit,
        weeklySpendingLimit: dailyLimit * 5,
        monthlySpendingLimit: dailyLimit * 20,
        perTransactionLimit: dailyLimit,
        blockedCategories: blockedCats,
      });
      pushToast('success', 'Batas belanja & preferensi disimpan');
    } catch (err) {
      pushToast('error', 'Gagal menyimpan batas belanja', err instanceof Error ? err.message : undefined);
    }
  };

  const handleBlockCard = async () => {
    if (!card) return;
    try {
      await updateRfidCardStatus({ actor: profile, card, status: 'LOST', notes: 'Dilaporkan hilang oleh Orang Tua' });
      setCard({ ...card, status: 'LOST' });
      pushToast('warning', 'Kartu berhasil diblokir', 'Transaksi dengan kartu ini otomatis ditolak.');
    } catch (err) {
      pushToast('error', 'Gagal memblokir kartu', err instanceof Error ? err.message : undefined);
    }
  };

  const handleTopupRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild) return;
    try {
      await submitTopupRequest({ actor: profile, student: activeChild, amount: topupAmount, proofNote: proofNote || 'Transfer manual' });
      setProofNote('');
      pushToast('success', 'Permintaan top-up terkirim', 'Menunggu verifikasi petugas kantin.');
    } catch (err) {
      pushToast('error', 'Gagal mengirim permintaan top-up', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6 max-w-[1280px] mx-auto">
      {children.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto">
          {children.map((c) => (
            <button key={c.id} type="button" onClick={() => setSelectedId(c.id)} className={`px-4 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${selectedId === c.id ? 'bg-[#243B64] text-white' : 'bg-white border border-[#EAE2D3] text-[#243B64]'}`}>
              {c.fullName} ({c.className})
            </button>
          ))}
        </div>
      )}

      {activeChild && (
        <div className="bg-[#243B64] text-white rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#C6A66B]">Monitoring Orang Tua / Wali</p>
            <h2 className="font-display text-2xl font-semibold mt-1">{activeChild.fullName}</h2>
            <p className="text-xs text-[#F5F0E6]/80 mt-0.5">
              NIS {activeChild.nis} · Kelas {activeChild.className} · Kartu {card ? `${card.uidMasked} (${card.status})` : 'Belum terdaftar'}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <div className="text-right">
              <p className="text-xs text-[#F5F0E6]/75">Saldo Wallet Anak</p>
              <p className="font-display text-3xl font-semibold text-[#C6A66B] tabular-nums">{formatRupiah(wallet?.balance || 0)}</p>
            </div>
            {card && card.status === 'ACTIVE' && (
              <button type="button" onClick={() => void handleBlockCard()} className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#A63A3A] text-white rounded-lg cursor-pointer whitespace-nowrap">
                <Lock className="w-3.5 h-3.5" />Blokir Kartu Hilang
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-semibold text-[#243B64]">Kontrol Batas Belanja & Kategori</h3>
            <div>
              <label className="block font-medium mb-1">Batas Belanja Harian (Rp)</label>
              <input type="number" min={0} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} className="w-full px-3 py-2 text-sm tabular-nums border border-[#D9DCE2] rounded-lg" />
            </div>
            <div>
              <p className="font-medium mb-1.5">Batasi Kategori Produk (opsional)</p>
              <div className="space-y-1.5">
                {categories.map((cat) => (
                  <label key={cat.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={blockedCats.includes(cat.id)}
                      onChange={() =>
                        setBlockedCats((prev) => prev.includes(cat.id) ? prev.filter((x) => x !== cat.id) : [...prev, cat.id])
                      }
                    />
                    <span>Larang pembelian {cat.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => void handleSaveLimits()} className="w-full py-2.5 bg-[#243B64] text-white font-semibold rounded-lg cursor-pointer">
              Simpan Pengaturan Anak
            </button>
          </div>

          <form onSubmit={handleTopupRequest} className="bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-[#243B64] flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4 text-[#C6A66B]" />
              <span>Ajukan Top-Up Saldo</span>
            </h3>
            <input type="number" min={10000} required value={topupAmount} onChange={(e) => setTopupAmount(Number(e.target.value))} className="w-full px-3 py-2 text-sm tabular-nums border border-[#D9DCE2] rounded-lg" />
            <input type="text" value={proofNote} onChange={(e) => setProofNote(e.target.value)} placeholder="Catatan referensi transfer (no. resi / bank)" className="w-full px-3 py-2 border border-[#D9DCE2] rounded-lg" />
            <button type="submit" className="w-full py-2.5 bg-[#C6A66B] text-[#1B2D4D] font-semibold rounded-lg cursor-pointer">
              Kirim Permintaan Top-Up
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#F2F3F5] font-semibold text-sm text-[#243B64]">Riwayat Pembelian Anak</div>
            <div className="divide-y divide-[#F2F3F5] text-xs max-h-96 overflow-y-auto">
              {sales.length === 0 ? (
                <p className="py-8 text-center text-[#646A75]">Belum ada transaksi pembelian.</p>
              ) : (
                sales.map((s) => (
                  <div key={s.id} className="px-5 py-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-[#30343B]">{(s.items || []).map((i) => `${i.name} (${i.quantity})`).join(', ') || s.receiptNumber}</p>
                      <p className="text-[11px] text-[#646A75]">{formatDateTime(s.createdAt)}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold text-[#243B64]">−{formatRupiah(s.total)}</p>
                      <StatusText label={s.status === 'COMPLETED' ? 'Berhasil' : 'Refund'} tone={s.status === 'COMPLETED' ? 'navy' : 'gold'} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {notifications.length > 0 && (
            <div className="bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-semibold text-[#243B64]">Notifikasi</h3>
              {notifications.slice(0, 5).map((n) => (
                <div key={n.id} onClick={() => void markNotificationRead(n.id)} className="p-3 rounded-lg bg-[#F5F0E6] text-xs cursor-pointer">
                  <p className="font-semibold text-[#243B64]">{n.title}</p>
                  <p className="text-[#646A75]">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

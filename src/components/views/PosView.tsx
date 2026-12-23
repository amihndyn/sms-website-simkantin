import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  CreditCard,
  Plus,
  Minus,
  Trash2,
  Banknote,
  Radio,
  Usb,
  Cable,
  Printer,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  RFIDGatewayAdapter,
  RFIDHIDAdapter,
  RFIDSerialAdapter,
  createManualDemoScanEvent,
} from '../../lib/rfidAdapters';
import {
  lookupRfidCard,
  processPosSaleTransaction,
} from '../../services/firestoreService';
import { formatDateTime, formatRupiah, normalizeUid, sanitizeId, todayKey } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import type {
  CashierShift,
  Product,
  ProductCategory,
  RfidCard,
  RfidSource,
  Sale,
  Student,
  UserProfile,
  Wallet,
} from '../../types/simkantin';
import { Modal, SafeImage, StatusText, useToast } from '../ui/Primitives';

interface CartEntry {
  product: Product;
  quantity: number;
}

export function PosView({
  profile,
  products,
  categories,
  activeShift,
  onSaleCompleted,
}: {
  profile: UserProfile;
  products: Product[];
  categories: ProductCategory[];
  activeShift: CashierShift | null;
  onSaleCompleted: () => Promise<void>;
}) {
  const { isOnline } = useAuth();
  const { pushToast } = useToast();

  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'WALLET_RFID' | 'CASH'>('WALLET_RFID');

  // RFID Reader State
  const [readerMode, setReaderMode] = useState<RfidSource>('USB_HID');
  const [readerStatus, setReaderStatus] = useState<'CONNECTED' | 'DISCONNECTED' | 'ERROR'>('DISCONNECTED');
  const [readerDetail, setReaderDetail] = useState('Menunggu reader...');
  const [manualUid, setManualUid] = useState('');

  // Scanned Identity
  const [lookingUp, setLookingUp] = useState(false);
  const [scannedCard, setScannedCard] = useState<RfidCard | null>(null);
  const [scannedStudent, setScannedStudent] = useState<Student | null>(null);
  const [scannedWallet, setScannedWallet] = useState<Wallet | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Checkout state
  const [processing, setProcessing] = useState(false);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const serialRef = useRef<RFIDSerialAdapter | null>(null);

  const handleCardUid = async (rawUid: string, sourceLabel: string) => {
    const uid = normalizeUid(rawUid);
    if (!uid) return;
    setLookingUp(true);
    setScanError(null);
    try {
      const res = await lookupRfidCard(uid);
      if (!res.card) {
        setScannedCard(null);
        setScannedStudent(null);
        setScannedWallet(null);
        setScanError(`Kartu UID ${uid} belum terdaftar di sistem.`);
        pushToast('error', 'Kartu Tidak Terdaftar', `UID ${uid} (${sourceLabel})`);
        return;
      }
      setScannedCard(res.card);
      setScannedStudent(res.student);
      setScannedWallet(res.wallet);
      if (res.card.status !== 'ACTIVE') {
        setScanError(`Kartu ini berstatus ${res.card.status} dan tidak dapat digunakan untuk membayar.`);
        pushToast('warning', `Kartu ${res.card.status}`, res.card.studentName);
      } else {
        pushToast('info', 'Kartu Terbaca', `${res.card.studentName} · ${res.card.studentClass || ''}`);
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal memeriksa kartu RFID.');
    } finally {
      setLookingUp(false);
    }
  };

  // Lifecycle of active RFID adapter
  useEffect(() => {
    const callbacks = {
      onScan: (ev: { uid: string; source: RfidSource }) => {
        void handleCardUid(ev.uid, ev.source);
      },
      onStatusChange: (status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR', detail?: string) => {
        setReaderStatus(status);
        if (detail) setReaderDetail(detail);
      },
    };

    if (readerMode === 'USB_HID') {
      const hid = new RFIDHIDAdapter('POS-HID-01', callbacks);
      hid.start();
      return () => hid.stop();
    }
    if (readerMode === 'ESP32_GATEWAY') {
      const gw = new RFIDGatewayAdapter(null, callbacks);
      gw.connect();
      return () => gw.disconnect();
    }
    setReaderStatus('DISCONNECTED');
    setReaderDetail('Klik "Hubungkan Serial" untuk memilih port USB Serial.');
    return () => {
      void serialRef.current?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readerMode]);

  const handleConnectSerial = async () => {
    const adapter = new RFIDSerialAdapter('POS-SERIAL-01', 9600, {
      onScan: (ev) => void handleCardUid(ev.uid, 'USB_SERIAL'),
      onStatusChange: (status, detail) => {
        setReaderStatus(status);
        if (detail) setReaderDetail(detail);
      },
    });
    serialRef.current = adapter;
    await adapter.connect();
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (selectedCat !== 'ALL' && p.categoryId !== selectedCat) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, selectedCat, search]);

  const subtotal = cart.reduce((sum, entry) => sum + entry.product.price * entry.quantity, 0);
  const total = Math.max(0, subtotal - discount);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      pushToast('warning', 'Stok Habis', product.name);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        if (prev[idx].quantity >= product.stock) {
          pushToast('warning', 'Mencapai batas stok', `${product.name} tersedia ${product.stock} ${product.unit}`);
          return prev;
        }
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((entry) => {
          if (entry.product.id !== productId) return entry;
          const nextQty = entry.quantity + delta;
          if (nextQty <= 0) return null;
          if (nextQty > entry.product.stock) return entry;
          return { ...entry, quantity: nextQty };
        })
        .filter((x): x is CartEntry => x !== null)
    );
  };

  const clearTransaction = () => {
    setCart([]);
    setDiscount(0);
    setScannedCard(null);
    setScannedStudent(null);
    setScannedWallet(null);
    setScanError(null);
    setManualUid('');
  };

  const handleCheckout = async () => {
    if (!cart.length) return;
    if (paymentMethod === 'WALLET_RFID') {
      if (!isOnline) {
        pushToast('error', 'Offline', 'Pembayaran saldo wallet membutuhkan koneksi server aktif.');
        return;
      }
      if (!scannedCard || scannedCard.status !== 'ACTIVE') {
        pushToast('error', 'Kartu RFID belum siap', 'Pindai kartu siswa yang aktif terlebih dahulu.');
        return;
      }
    }

    setProcessing(true);
    try {
      const idempotencyKey = sanitizeId('IDEM');
      const sale = await processPosSaleTransaction({
        actor: profile,
        paymentMethod,
        cartItems: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        cardUid: scannedCard?.uid,
        discount,
        deviceId: readerMode === 'ESP32_GATEWAY' ? 'ESP32-GATEWAY' : readerMode === 'USB_SERIAL' ? 'POS-SERIAL-01' : 'POS-HID-01',
        shiftId: activeShift?.id,
        idempotencyKey,
      });
      setConfirmOpen(false);
      setReceipt(sale);
      clearTransaction();
      await onSaleCompleted();
      pushToast('success', 'Transaksi berhasil!', `${sale.receiptNumber} · ${formatRupiah(sale.total)}`);
    } catch (err) {
      pushToast('error', 'Transaksi ditolak', err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    } finally {
      setProcessing(false);
    }
  };

  const spentToday =
    scannedWallet && scannedWallet.lastSpentDate === todayKey() ? scannedWallet.spentToday || 0 : 0;
  const remainingDailyLimit = scannedWallet
    ? Math.max(0, (scannedWallet.dailySpendingLimit || scannedStudent?.dailySpendingLimit || 0) - spentToday)
    : 0;

  return (
    <div className="max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left Area: Catalog */}
      <div className="xl:col-span-7 space-y-4">
        {/* Search & Category Filter */}
        <div className="bg-white border border-[#EAE2D3] rounded-xl p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#646A75] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama menu atau kode SKU..."
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCat('ALL')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCat === 'ALL'
                  ? 'bg-[#243B64] text-white'
                  : 'bg-[#F2F3F5] text-[#30343B] hover:bg-[#EAE2D3]'
              }`}
            >
              Semua Menu
            </button>
            {categories.filter((c) => c.active).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCat(cat.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCat === cat.id
                    ? 'bg-[#243B64] text-white'
                    : 'bg-[#F2F3F5] text-[#30343B] hover:bg-[#EAE2D3]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#EAE2D3] rounded-xl p-10 text-center text-xs text-[#646A75]">
            Tidak ada produk tersedia untuk filter ini. Tambahkan produk di menu Produk & Menu atau muat katalog awal dari Dashboard.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {filteredProducts.map((product) => {
              const outOfStock = product.stock <= 0;
              const inCart = cart.find((c) => c.product.id === product.id)?.quantity || 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  className={`text-left bg-white border rounded-xl overflow-hidden transition-colors cursor-pointer flex flex-col ${
                    inCart > 0 ? 'border-[#243B64] ring-1 ring-[#243B64]/20' : 'border-[#EAE2D3] hover:border-[#C6A66B]'
                  } ${outOfStock ? 'opacity-55 cursor-not-allowed' : ''}`}
                >
                  <div className="relative aspect-[4/3] w-full bg-[#F5F0E6] overflow-hidden">
                    <SafeImage
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-[11px] text-[#646A75] truncate">{product.categoryName || product.sku}</p>
                      <h4 className="text-xs font-semibold text-[#30343B] mt-0.5 line-clamp-2 leading-snug">
                        {product.name}
                      </h4>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <span className="text-sm font-display font-semibold text-[#243B64] tabular-nums">
                        {formatRupiah(product.price)}
                      </span>
                      <span className={`text-[11px] tabular-nums ${product.stock <= product.minStock ? 'text-[#A63A3A] font-medium' : 'text-[#646A75]'}`}>
                        {outOfStock ? 'Habis' : `Stok ${product.stock}`}
                      </span>
                    </div>
                    {inCart > 0 && (
                      <p className="mt-1.5 text-[11px] font-medium text-[#A6864C]">
                        Di keranjang: {inCart} {product.unit}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Area: RFID Scanner + Student Identity + Cart */}
      <div className="xl:col-span-5 space-y-4">
        {/* RFID Reader Panel */}
        <div className="bg-white border border-[#EAE2D3] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#243B64] flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#C6A66B]" />
              <span>Reader RFID</span>
            </h3>
            <StatusText
              label={readerStatus === 'CONNECTED' ? 'Terhubung' : readerStatus === 'ERROR' ? 'Gangguan' : 'Siaga'}
              tone={readerStatus === 'CONNECTED' ? 'navy' : readerStatus === 'ERROR' ? 'crimson' : 'gold'}
            />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F3F5] rounded-lg">
            {[
              { id: 'USB_HID' as RfidSource, label: 'USB HID', icon: Usb },
              { id: 'USB_SERIAL' as RfidSource, label: 'Serial', icon: Cable },
              { id: 'ESP32_GATEWAY' as RfidSource, label: 'ESP32', icon: Radio },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setReaderMode(m.id)}
                  className={`flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                    readerMode === m.id ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646A75] hover:text-[#243B64]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#646A75]">
            <span className="truncate">{readerDetail}</span>
            {readerMode === 'USB_SERIAL' && (
              <button
                type="button"
                onClick={() => void handleConnectSerial()}
                className="px-2.5 py-1 bg-[#243B64] text-white rounded-md font-medium whitespace-nowrap cursor-pointer"
              >
                Hubungkan Serial
              </button>
            )}
          </div>

          {/* Dedicated Capture / DEMO Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const ev = createManualDemoScanEvent(manualUid, readerMode);
              void handleCardUid(ev.uid, 'MANUAL');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              data-rfid-capture="true"
              value={manualUid}
              onChange={(e) => setManualUid(e.target.value.toUpperCase())}
              placeholder="Tempel kartu atau ketik UID..."
              className="flex-1 px-3 py-2 text-xs font-mono border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64]"
            />
            <button
              type="submit"
              disabled={lookingUp || !manualUid.trim()}
              className="px-3.5 py-2 text-xs font-medium bg-[#F5F0E6] text-[#243B64] border border-[#C6A66B] hover:bg-[#C6A66B] hover:text-[#1B2D4D] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {lookingUp ? 'Cek...' : 'Cek UID'}
            </button>
          </form>

          {/* Scanned Student Identity */}
          {scanError && (
            <div className="p-3 rounded-lg bg-[#FDF5F5] border border-[#A63A3A]/30 text-xs text-[#A63A3A] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{scanError}</span>
            </div>
          )}

          {scannedCard && scannedStudent && scannedWallet && (
            <div className="p-3.5 rounded-lg bg-[#F5F0E6] border border-[#C6A66B]/60 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#243B64]">{scannedStudent.fullName}</p>
                  <p className="text-[11px] text-[#646A75]">
                    {scannedStudent.nis} · {scannedStudent.className} · Kartu {scannedCard.uidMasked}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setScannedCard(null);
                    setScannedStudent(null);
                    setScannedWallet(null);
                  }}
                  className="text-[#646A75] hover:text-[#243B64] cursor-pointer"
                  aria-label="Hapus pilihan siswa"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#EAE2D3]">
                <div>
                  <p className="text-[10px] text-[#646A75]">Saldo Wallet</p>
                  <p className="text-sm font-display font-semibold text-[#243B64] tabular-nums">
                    {formatRupiah(scannedWallet.balance)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#646A75]">Sisa Batas Harian</p>
                  <p className="text-sm font-display font-semibold text-[#A6864C] tabular-nums">
                    {formatRupiah(remainingDailyLimit)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Cart & Payment Panel */}
        <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#F2F3F5] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#243B64]">Keranjang Belanja</h3>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearTransaction}
                className="text-[11px] text-[#A63A3A] hover:underline cursor-pointer"
              >
                Kosongkan
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[#F2F3F5]">
            {cart.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#646A75]">
                Pilih produk di sebelah kiri untuk menambahkan ke keranjang.
              </p>
            ) : (
              cart.map(({ product, quantity }) => (
                <div key={product.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-[#30343B] truncate">{product.name}</p>
                    <p className="text-[11px] text-[#646A75] tabular-nums">
                      {formatRupiah(product.price)} × {quantity}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateQty(product.id, -1)}
                      className="w-7 h-7 rounded-md border border-[#D9DCE2] flex items-center justify-center hover:bg-[#F2F3F5] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-semibold tabular-nums">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQty(product.id, 1)}
                      className="w-7 h-7 rounded-md border border-[#D9DCE2] flex items-center justify-center hover:bg-[#F2F3F5] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateQty(product.id, -quantity)}
                      className="w-7 h-7 rounded-md text-[#A63A3A] hover:bg-[#FDF5F5] flex items-center justify-center cursor-pointer ml-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 border-t border-[#F2F3F5] space-y-3 bg-[#FAF9F6]">
            {/* Payment Method */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('WALLET_RFID')}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  paymentMethod === 'WALLET_RFID'
                    ? 'bg-[#243B64] text-white border-[#243B64]'
                    : 'bg-white text-[#30343B] border-[#D9DCE2]'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Wallet RFID</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('CASH')}
                className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  paymentMethod === 'CASH'
                    ? 'bg-[#243B64] text-white border-[#243B64]'
                    : 'bg-white text-[#30343B] border-[#D9DCE2]'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                <span>Tunai</span>
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-[#646A75]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-[#646A75]">
                <span>Diskon (Rp)</span>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  value={discount || ''}
                  onChange={(e) => setDiscount(Math.min(subtotal, Math.max(0, Number(e.target.value) || 0)))}
                  placeholder="0"
                  className="w-24 px-2 py-1 text-right text-xs tabular-nums border border-[#D9DCE2] rounded bg-white"
                />
              </div>
              <div className="flex justify-between pt-2 border-t border-[#EAE2D3] text-base font-display font-semibold text-[#243B64]">
                <span>Total Bayar</span>
                <span className="tabular-nums">{formatRupiah(total)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || (paymentMethod === 'WALLET_RFID' && (!isOnline || !scannedCard || scannedCard.status !== 'ACTIVE'))}
              onClick={() => setConfirmOpen(true)}
              className="w-full py-3 bg-[#243B64] hover:bg-[#1B2D4D] disabled:opacity-45 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Proses Pembayaran · {formatRupiah(total)}
            </button>
            {paymentMethod === 'WALLET_RFID' && !isOnline && (
              <p className="text-[11px] text-[#A63A3A] text-center">
                Mode Offline: Gunakan metode Tunai hingga koneksi server kembali normal.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <Modal
        open={confirmOpen}
        title="Konfirmasi Pembayaran"
        subtitle={paymentMethod === 'WALLET_RFID' ? 'Pembayaran akan memotong saldo wallet siswa secara atomik di server.' : 'Pembayaran tunai akan dicatat dan stok produk dikurangi.'}
        onClose={() => setConfirmOpen(false)}
      >
        <div className="space-y-4 text-xs">
          {paymentMethod === 'WALLET_RFID' && scannedStudent && scannedWallet && (
            <div className="p-3.5 rounded-lg bg-[#F5F0E6] border border-[#EAE2D3] space-y-1">
              <p className="font-semibold text-[#243B64]">{scannedStudent.fullName} · {scannedStudent.className}</p>
              <p className="text-[#646A75]">Saldo saat ini: <span className="font-semibold text-[#243B64] tabular-nums">{formatRupiah(scannedWallet.balance)}</span></p>
              <p className="text-[#646A75]">Estimasi sisa saldo: <span className="font-semibold text-[#A6864C] tabular-nums">{formatRupiah(scannedWallet.balance - total)}</span></p>
            </div>
          )}
          <div className="flex justify-between items-center text-sm font-display font-semibold text-[#243B64] pt-2 border-t border-[#F2F3F5]">
            <span>Total Tagihan ({cart.reduce((a, b) => a + b.quantity, 0)} item)</span>
            <span className="tabular-nums">{formatRupiah(total)}</span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setConfirmOpen(false)} className="px-4 py-2 text-xs font-medium text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">
              Batal
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleCheckout()}
              className="px-5 py-2 text-xs font-semibold bg-[#243B64] text-white hover:bg-[#1B2D4D] rounded-lg cursor-pointer disabled:opacity-60"
            >
              {processing ? 'Memproses...' : 'Ya, Konfirmasi Bayar'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Receipt Modal */}
      <Modal open={Boolean(receipt)} title="Struk Pembayaran" subtitle="Transaksi berhasil tersimpan secara atomik di Cloud Firestore." onClose={() => setReceipt(null)}>
        {receipt && (
          <div className="space-y-4">
            <div className="text-center pb-3 border-b border-dashed border-[#D9DCE2]">
              <CheckCircle2 className="w-8 h-8 text-[#243B64] mx-auto mb-1.5" />
              <h4 className="font-display text-lg font-semibold text-[#243B64]">Transaksi berhasil!</h4>
              <p className="text-xs text-[#646A75]">SD Islam Al Ikhlas · Kantin Digital</p>
              <p className="font-mono text-[11px] text-[#30343B] mt-1">{receipt.receiptNumber}</p>
              <p className="text-[11px] text-[#646A75]">{formatDateTime(receipt.createdAt)}</p>
            </div>

            {receipt.studentName && (
              <div className="text-xs space-y-0.5 pb-3 border-b border-dashed border-[#D9DCE2]">
                <p><span className="text-[#646A75]">Siswa:</span> <span className="font-semibold text-[#243B64]">{receipt.studentName}</span></p>
                <p><span className="text-[#646A75]">Kelas:</span> {receipt.studentClass || '—'}</p>
                <p><span className="text-[#646A75]">Kartu:</span> <span className="font-mono">{receipt.cardUidMasked || '—'}</span></p>
              </div>
            )}

            <div className="space-y-1.5 text-xs pb-3 border-b border-dashed border-[#D9DCE2]">
              {(receipt.items || []).map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span>{item.name} × {item.quantity}</span>
                  <span className="tabular-nums font-medium">{formatRupiah(item.subtotal)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between font-display font-semibold text-sm text-[#243B64]">
                <span>Total Pembayaran</span>
                <span className="tabular-nums">{formatRupiah(receipt.total)}</span>
              </div>
              {receipt.paymentMethod === 'WALLET_RFID' && (
                <>
                  <div className="flex justify-between text-[#646A75]">
                    <span>Saldo Sebelum</span>
                    <span className="tabular-nums">{formatRupiah(receipt.balanceBefore || 0)}</span>
                  </div>
                  <div className="flex justify-between text-[#243B64] font-semibold">
                    <span>Saldo Setelah</span>
                    <span className="tabular-nums">{formatRupiah(receipt.balanceAfter || 0)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="flex gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium bg-[#F5F0E6] text-[#243B64] border border-[#C6A66B] rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Struk</span>
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="flex-1 py-2.5 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer"
              >
                Transaksi Berikutnya
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

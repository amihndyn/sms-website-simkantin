import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  runTransaction,
  serverTimestamp,
  query,
  where,
  limit,
  orderBy,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { maskCardUid, normalizeUid, sanitizeId, todayKey } from '../lib/format';
import { SIMKANTIN_IMAGES } from '../lib/images';
import type {
  AppNotification,
  AuditLog,
  CardStatus,
  CardType,
  CashierShift,
  InventoryMoveType,
  InventoryMovement,
  Product,
  ProductCategory,
  RfidCard,
  RfidDevice,
  Sale,
  SaleItem,
  Student,
  SystemSettings,
  TopupRequest,
  UserProfile,
  UserRole,
  Wallet,
  WalletTransaction,
} from '../types/simkantin';

// ---- Audit Helper ----
export async function logAudit(params: {
  actor: UserProfile;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = sanitizeId('AUD');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      id,
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      actorRole: params.actor.role,
      action: params.action,
      targetCollection: params.targetCollection,
      targetId: params.targetId,
      summary: params.summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log skipped:', err);
  }
}

// ---- Notification Helper ----
export async function createNotification(params: {
  recipientUid: string;
  studentId?: string;
  category: AppNotification['category'];
  title: string;
  message: string;
}): Promise<void> {
  const id = sanitizeId('NTF');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientUid: params.recipientUid,
      ...(params.studentId ? { studentId: params.studentId } : {}),
      category: params.category,
      title: params.title.slice(0, 120),
      message: params.message.slice(0, 320),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification skipped:', err);
  }
}

// ---- Read Queries (bounded by limit for quota safety) ----
export async function fetchAllStaffData(): Promise<{
  students: Student[];
  cards: RfidCard[];
  devices: RfidDevice[];
  wallets: Wallet[];
  categories: ProductCategory[];
  products: Product[];
  sales: Sale[];
  walletTx: WalletTransaction[];
  inventoryMoves: InventoryMovement[];
  shifts: CashierShift[];
  topupRequests: TopupRequest[];
  settings: SystemSettings | null;
}> {
  const [
    studentsSnap,
    cardsSnap,
    devicesSnap,
    walletsSnap,
    catSnap,
    prodSnap,
    salesSnap,
    wtxSnap,
    invSnap,
    shiftSnap,
    topupSnap,
    settingsSnap,
  ] = await Promise.all([
    getDocs(query(collection(db, 'students'), limit(200))),
    getDocs(query(collection(db, 'rfid_cards'), limit(250))),
    getDocs(query(collection(db, 'rfid_devices'), limit(50))),
    getDocs(query(collection(db, 'wallets'), limit(200))),
    getDocs(query(collection(db, 'product_categories'), limit(50))),
    getDocs(query(collection(db, 'products'), limit(200))),
    getDocs(query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(150))),
    getDocs(query(collection(db, 'wallet_transactions'), orderBy('createdAt', 'desc'), limit(150))),
    getDocs(query(collection(db, 'inventory_movements'), orderBy('createdAt', 'desc'), limit(150))),
    getDocs(query(collection(db, 'cashier_shifts'), orderBy('startedAt', 'desc'), limit(50))),
    getDocs(query(collection(db, 'topup_requests'), orderBy('createdAt', 'desc'), limit(100))),
    getDoc(doc(db, 'system_settings', 'default')),
  ]);

  return {
    students: studentsSnap.docs.map((d) => d.data() as Student),
    cards: cardsSnap.docs.map((d) => d.data() as RfidCard),
    devices: devicesSnap.docs.map((d) => d.data() as RfidDevice),
    wallets: walletsSnap.docs.map((d) => d.data() as Wallet),
    categories: catSnap.docs.map((d) => d.data() as ProductCategory),
    products: prodSnap.docs.map((d) => d.data() as Product),
    sales: salesSnap.docs.map((d) => d.data() as Sale),
    walletTx: wtxSnap.docs.map((d) => d.data() as WalletTransaction),
    inventoryMoves: invSnap.docs.map((d) => d.data() as InventoryMovement),
    shifts: shiftSnap.docs.map((d) => d.data() as CashierShift),
    topupRequests: topupSnap.docs.map((d) => d.data() as TopupRequest),
    settings: settingsSnap.exists() ? (settingsSnap.data() as SystemSettings) : null,
  };
}

export async function fetchUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(150)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  try {
    const snap = await getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'audit_logs');
  }
}

export async function fetchPortalNotifications(uid: string): Promise<AppNotification[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50))
    );
    return snap.docs
      .map((d) => d.data() as AppNotification)
      .sort((a, b) => {
        const ta = typeof (a.createdAt as { toMillis?: () => number })?.toMillis === 'function' ? (a.createdAt as { toMillis: () => number }).toMillis() : 0;
        const tb = typeof (b.createdAt as { toMillis?: () => number })?.toMillis === 'function' ? (b.createdAt as { toMillis: () => number }).toMillis() : 0;
        return tb - ta;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

// ---- Lookup Card by UID (used by POS & RFID Test) ----
export async function lookupRfidCard(rawUid: string): Promise<{
  card: RfidCard | null;
  student: Student | null;
  wallet: Wallet | null;
}> {
  const uid = normalizeUid(rawUid);
  if (!uid) return { card: null, student: null, wallet: null };
  const cardSnap = await getDoc(doc(db, 'rfid_cards', uid));
  if (!cardSnap.exists()) return { card: null, student: null, wallet: null };
  const card = cardSnap.data() as RfidCard;
  const [stuSnap, walSnap] = await Promise.all([
    getDoc(doc(db, 'students', card.studentId)),
    getDoc(doc(db, 'wallets', card.studentId)),
  ]);
  return {
    card,
    student: stuSnap.exists() ? (stuSnap.data() as Student) : null,
    wallet: walSnap.exists() ? (walSnap.data() as Wallet) : null,
  };
}

// ---- Atomic POS Checkout Transaction (Wallet Debit + Stock Decrement + Immutable Ledger + Sale) ----
export async function processPosSaleTransaction(params: {
  actor: UserProfile;
  paymentMethod: 'WALLET_RFID' | 'CASH';
  cartItems: Array<{ productId: string; quantity: number }>;
  cardUid?: string;
  discount?: number;
  deviceId?: string;
  shiftId?: string;
  idempotencyKey: string;
}): Promise<Sale> {
  if (!params.cartItems.length) {
    throw new Error('Keranjang belanja masih kosong.');
  }

  const saleId = sanitizeId('SALE');
  const receiptNumber = `TRX-${todayKey().replace(/-/g, '')}-${saleId.slice(-5)}`;
  const today = todayKey();
  const discount = Math.max(0, Math.floor(params.discount || 0));

  try {
    const completedSale = await runTransaction(db, async (tx) => {
      // 1. Validate products & recalculate totals from authoritative Firestore prices (never trust frontend price)
      const productDocs: Array<{ product: Product; qty: number }> = [];
      let subtotal = 0;

      for (const item of params.cartItems) {
        if (item.quantity <= 0 || !Number.isInteger(item.quantity)) {
          throw new Error('Jumlah produk tidak valid.');
        }
        const prodRef = doc(db, 'products', item.productId);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) throw new Error('Produk tidak ditemukan di database.');
        const product = prodSnap.data() as Product;
        if (!product.active) throw new Error(`Produk "${product.name}" sedang tidak aktif.`);
        if (product.stock < item.quantity) {
          throw new Error(`Stok "${product.name}" tidak mencukupi (sisa ${product.stock}).`);
        }
        subtotal += product.price * item.quantity;
        productDocs.push({ product, qty: item.quantity });
      }

      const total = Math.max(0, subtotal - discount);
      let student: Student | null = null;
      let wallet: Wallet | null = null;
      let card: RfidCard | null = null;
      let balanceBefore = 0;
      let balanceAfter = 0;
      let newSpentToday = 0;

      // 2. If WALLET_RFID, verify card + student + wallet + spending limit + restricted categories
      if (params.paymentMethod === 'WALLET_RFID') {
        const cleanUid = normalizeUid(params.cardUid || '');
        if (!cleanUid) throw new Error('Silakan pindai kartu RFID siswa terlebih dahulu.');

        const cardSnap = await tx.get(doc(db, 'rfid_cards', cleanUid));
        if (!cardSnap.exists()) throw new Error('Kartu RFID belum terdaftar di sistem.');
        card = cardSnap.data() as RfidCard;
        if (card.status !== 'ACTIVE') {
          throw new Error(`Kartu RFID tidak aktif (status: ${card.status}). Transaksi ditolak.`);
        }

        const stuSnap = await tx.get(doc(db, 'students', card.studentId));
        if (!stuSnap.exists()) throw new Error('Data siswa tidak ditemukan.');
        student = stuSnap.data() as Student;
        if (student.status !== 'ACTIVE') {
          throw new Error('Akun siswa tidak aktif.');
        }

        // Category restriction check (parental control)
        const blockedCats = student.blockedCategories || [];
        for (const { product } of productDocs) {
          if (blockedCats.includes(product.categoryId)) {
            throw new Error(`Kategori "${product.categoryName || product.categoryId}" dibatasi oleh orang tua.`);
          }
        }

        const walSnap = await tx.get(doc(db, 'wallets', student.id));
        if (!walSnap.exists()) throw new Error('Wallet digital siswa belum diaktifkan.');
        wallet = walSnap.data() as Wallet;
        if (wallet.status !== 'ACTIVE') {
          throw new Error(`Wallet siswa sedang ${wallet.status}.`);
        }

        balanceBefore = wallet.balance;
        if (balanceBefore < total) {
          throw new Error(`Saldo tidak mencukupi. Saldo: Rp${balanceBefore.toLocaleString('id-ID')}, Tagihan: Rp${total.toLocaleString('id-ID')}.`);
        }

        const spentSoFar = wallet.lastSpentDate === today ? wallet.spentToday || 0 : 0;
        const effectiveDailyLimit = wallet.dailySpendingLimit || student.dailySpendingLimit || 0;
        if (effectiveDailyLimit > 0 && spentSoFar + total > effectiveDailyLimit) {
          throw new Error(
            `Melebihi batas belanja harian (terpakai Rp${spentSoFar.toLocaleString('id-ID')} dari batas Rp${effectiveDailyLimit.toLocaleString('id-ID')}).`
          );
        }

        if (student.perTransactionLimit && student.perTransactionLimit > 0 && total > student.perTransactionLimit) {
          throw new Error(`Melebihi batas per transaksi (maksimal Rp${student.perTransactionLimit.toLocaleString('id-ID')}).`);
        }

        balanceAfter = balanceBefore - total;
        newSpentToday = spentSoFar + total;
      }

      // 3. Atomic writes — decrement product stock & write immutable inventory movement
      const saleItems: SaleItem[] = [];
      for (const { product, qty } of productDocs) {
        const nextStock = product.stock - qty;
        tx.update(doc(db, 'products', product.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });

        const movId = sanitizeId('MOV');
        tx.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: product.id,
          productName: product.name,
          type: 'SALE' as InventoryMoveType,
          quantity: qty,
          stockBefore: product.stock,
          stockAfter: nextStock,
          reason: `Penjualan POS ${receiptNumber}`,
          referenceId: saleId,
          actorUid: params.actor.uid,
          actorName: params.actor.displayName,
          createdAt: serverTimestamp(),
        });

        saleItems.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          categoryId: product.categoryId,
          price: product.price,
          quantity: qty,
          subtotal: product.price * qty,
        });
      }

      // 4. Debit wallet & write immutable ledger record
      if (params.paymentMethod === 'WALLET_RFID' && wallet && student) {
        tx.update(doc(db, 'wallets', wallet.walletId), {
          balance: balanceAfter,
          spentToday: newSpentToday,
          lastSpentDate: today,
          updatedAt: serverTimestamp(),
        });

        const wtxId = sanitizeId('WTX');
        tx.set(doc(db, 'wallet_transactions', wtxId), {
          id: wtxId,
          walletId: wallet.walletId,
          studentId: student.id,
          studentName: student.fullName,
          type: 'PURCHASE',
          amount: total,
          balanceBefore,
          balanceAfter,
          referenceId: saleId,
          idempotencyKey: params.idempotencyKey,
          description: `Pembelian kantin (${receiptNumber})`,
          actorUid: params.actor.uid,
          actorName: params.actor.displayName,
          createdAt: serverTimestamp(),
        });
      }

      // 5. Write Sale record
      const salePayload: Sale = {
        id: saleId,
        receiptNumber,
        idempotencyKey: params.idempotencyKey,
        ...(student ? { studentId: student.id, studentName: student.fullName, studentNis: student.nis, studentClass: student.className } : {}),
        ...(card ? { cardUidMasked: card.uidMasked } : {}),
        cashierUid: params.actor.uid,
        cashierName: params.actor.displayName,
        ...(params.shiftId ? { shiftId: params.shiftId } : {}),
        deviceId: params.deviceId || 'POS-UTAMA',
        paymentMethod: params.paymentMethod,
        items: saleItems,
        subtotal,
        discount,
        total,
        ...(params.paymentMethod === 'WALLET_RFID' ? { balanceBefore, balanceAfter } : {}),
        status: 'COMPLETED',
        createdAt: serverTimestamp(),
      };
      tx.set(doc(db, 'sales', saleId), salePayload);

      // Return enriched object for immediate receipt modal display
      return {
        ...salePayload,
        createdAt: new Date(),
      };
    });

    await logAudit({
      actor: params.actor,
      action: 'POS_SALE',
      targetCollection: 'sales',
      targetId: completedSale.id,
      summary: `Transaksi ${completedSale.receiptNumber} (${completedSale.paymentMethod}) sebesar Rp${completedSale.total.toLocaleString('id-ID')}`,
    });

    return completedSale;
  } catch (err) {
    if (err instanceof Error && !err.message.toLowerCase().includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, 'sales');
  }
}

// ---- Atomic Wallet Top-Up Transaction ----
export async function processWalletTopup(params: {
  actor: UserProfile;
  studentId: string;
  amount: number;
  description?: string;
  idempotencyKey: string;
  topupRequestId?: string;
}): Promise<{ balanceBefore: number; balanceAfter: number }> {
  const amount = Math.floor(params.amount);
  if (amount <= 0) throw new Error('Nominal top-up harus lebih dari 0.');

  const result = await runTransaction(db, async (tx) => {
    const walRef = doc(db, 'wallets', params.studentId);
    const walSnap = await tx.get(walRef);
    if (!walSnap.exists()) throw new Error('Wallet siswa tidak ditemukan.');
    const wallet = walSnap.data() as Wallet;

    const balanceBefore = wallet.balance;
    const balanceAfter = balanceBefore + amount;

    tx.update(walRef, {
      balance: balanceAfter,
      updatedAt: serverTimestamp(),
    });

    const wtxId = sanitizeId('WTX');
    tx.set(doc(db, 'wallet_transactions', wtxId), {
      id: wtxId,
      walletId: wallet.walletId,
      studentId: wallet.studentId,
      studentName: wallet.studentName || '',
      type: 'TOP_UP',
      amount,
      balanceBefore,
      balanceAfter,
      referenceId: params.topupRequestId || wtxId,
      idempotencyKey: params.idempotencyKey,
      description: params.description || 'Top-up saldo melalui petugas kantin',
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      createdAt: serverTimestamp(),
    });

    if (params.topupRequestId) {
      tx.update(doc(db, 'topup_requests', params.topupRequestId), {
        status: 'APPROVED',
        reviewedBy: params.actor.uid,
        updatedAt: serverTimestamp(),
      });
    }

    return { balanceBefore, balanceAfter, studentName: wallet.studentName || params.studentId };
  });

  await logAudit({
    actor: params.actor,
    action: 'WALLET_TOPUP',
    targetCollection: 'wallets',
    targetId: params.studentId,
    summary: `Top-up Rp${amount.toLocaleString('id-ID')} untuk ${result.studentName} (Saldo akhir: Rp${result.balanceAfter.toLocaleString('id-ID')})`,
  });

  return { balanceBefore: result.balanceBefore, balanceAfter: result.balanceAfter };
}

// ---- Atomic Sale Refund / Reversal (never deletes original sale) ----
export async function processSaleRefund(params: {
  actor: UserProfile;
  sale: Sale;
  reason: string;
}): Promise<void> {
  if (params.sale.status !== 'COMPLETED') {
    throw new Error('Transaksi ini sudah di-refund atau dibatalkan.');
  }

  await runTransaction(db, async (tx) => {
    const saleRef = doc(db, 'sales', params.sale.id);
    const saleSnap = await tx.get(saleRef);
    if (!saleSnap.exists()) throw new Error('Transaksi tidak ditemukan.');
    if ((saleSnap.data() as Sale).status !== 'COMPLETED') {
      throw new Error('Transaksi sudah diproses sebelumnya.');
    }

    tx.update(saleRef, { status: 'REFUNDED' });

    if (params.sale.paymentMethod === 'WALLET_RFID' && params.sale.studentId) {
      const walRef = doc(db, 'wallets', params.sale.studentId);
      const walSnap = await tx.get(walRef);
      if (!walSnap.exists()) throw new Error('Wallet siswa tidak ditemukan.');
      const wallet = walSnap.data() as Wallet;
      const balanceBefore = wallet.balance;
      const balanceAfter = balanceBefore + params.sale.total;

      tx.update(walRef, {
        balance: balanceAfter,
        updatedAt: serverTimestamp(),
      });

      const wtxId = sanitizeId('WTX');
      tx.set(doc(db, 'wallet_transactions', wtxId), {
        id: wtxId,
        walletId: wallet.walletId,
        studentId: wallet.studentId,
        studentName: wallet.studentName || '',
        type: 'REFUND',
        amount: params.sale.total,
        balanceBefore,
        balanceAfter,
        referenceId: params.sale.id,
        description: `Refund ${params.sale.receiptNumber}: ${params.reason}`,
        actorUid: params.actor.uid,
        actorName: params.actor.displayName,
        createdAt: serverTimestamp(),
      });
    }

    for (const item of params.sale.items || []) {
      const prodRef = doc(db, 'products', item.productId);
      const prodSnap = await tx.get(prodRef);
      if (prodSnap.exists()) {
        const prod = prodSnap.data() as Product;
        const nextStock = prod.stock + item.quantity;
        tx.update(prodRef, { stock: nextStock, updatedAt: serverTimestamp() });
        const movId = sanitizeId('MOV');
        tx.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: prod.id,
          productName: prod.name,
          type: 'RETURN',
          quantity: item.quantity,
          stockBefore: prod.stock,
          stockAfter: nextStock,
          reason: `Refund ${params.sale.receiptNumber}: ${params.reason}`,
          referenceId: params.sale.id,
          actorUid: params.actor.uid,
          actorName: params.actor.displayName,
          createdAt: serverTimestamp(),
        });
      }
    }
  });

  await logAudit({
    actor: params.actor,
    action: 'SALE_REFUND',
    targetCollection: 'sales',
    targetId: params.sale.id,
    summary: `Refund ${params.sale.receiptNumber} Rp${params.sale.total.toLocaleString('id-ID')} (${params.reason})`,
  });
}

// ---- Create Student + Digital Wallet Atomically ----
export async function createStudentWithWallet(params: {
  actor: UserProfile;
  nis: string;
  fullName: string;
  className: string;
  gender: 'L' | 'P';
  dailySpendingLimit: number;
  initialBalance?: number;
}): Promise<Student> {
  const studentId = sanitizeId('STU');
  const student: Student = {
    id: studentId,
    nis: params.nis.trim(),
    fullName: params.fullName.trim(),
    className: params.className.trim(),
    gender: params.gender,
    parentUids: [],
    blockedCategories: [],
    dailySpendingLimit: Math.max(0, Math.floor(params.dailySpendingLimit)),
    weeklySpendingLimit: Math.max(0, Math.floor(params.dailySpendingLimit * 5)),
    monthlySpendingLimit: Math.max(0, Math.floor(params.dailySpendingLimit * 20)),
    perTransactionLimit: Math.max(0, Math.floor(params.dailySpendingLimit)),
    status: 'ACTIVE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'students', studentId), student);
  batch.set(doc(db, 'wallets', studentId), {
    walletId: studentId,
    studentId,
    studentName: student.fullName,
    balance: Math.max(0, Math.floor(params.initialBalance || 0)),
    dailySpendingLimit: student.dailySpendingLimit,
    spentToday: 0,
    lastSpentDate: todayKey(),
    status: 'ACTIVE',
    updatedAt: serverTimestamp(),
  });
  if ((params.initialBalance || 0) > 0) {
    const wtxId = sanitizeId('WTX');
    batch.set(doc(db, 'wallet_transactions', wtxId), {
      id: wtxId,
      walletId: studentId,
      studentId,
      studentName: student.fullName,
      type: 'TOP_UP',
      amount: Math.floor(params.initialBalance || 0),
      balanceBefore: 0,
      balanceAfter: Math.floor(params.initialBalance || 0),
      referenceId: studentId,
      description: 'Saldo awal registrasi siswa',
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();
  await logAudit({
    actor: params.actor,
    action: 'CREATE_STUDENT',
    targetCollection: 'students',
    targetId: studentId,
    summary: `Menambahkan siswa ${student.fullName} (${student.nis}) kelas ${student.className}`,
  });
  return student;
}

// ---- Update Student Profile (syncs dailySpendingLimit & studentName to Wallet) ----
export async function updateStudentProfile(params: {
  actor: UserProfile;
  studentId: string;
  nis: string;
  fullName: string;
  className: string;
  gender: 'L' | 'P';
  dailySpendingLimit: number;
  status: 'ACTIVE' | 'INACTIVE' | 'GRADUATED';
}): Promise<void> {
  const limitVal = Math.max(0, Math.floor(params.dailySpendingLimit));
  const cleanName = params.fullName.trim();
  const batch = writeBatch(db);
  batch.update(doc(db, 'students', params.studentId), {
    nis: params.nis.trim(),
    fullName: cleanName,
    className: params.className.trim(),
    gender: params.gender,
    dailySpendingLimit: limitVal,
    weeklySpendingLimit: limitVal * 5,
    monthlySpendingLimit: limitVal * 20,
    perTransactionLimit: limitVal,
    status: params.status,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'wallets', params.studentId), {
    studentName: cleanName,
    dailySpendingLimit: limitVal,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await logAudit({
    actor: params.actor,
    action: 'UPDATE_STUDENT',
    targetCollection: 'students',
    targetId: params.studentId,
    summary: `Memperbarui data siswa ${cleanName} (${params.nis}) kelas ${params.className}`,
  });
}

// ---- Register / Replace RFID Card (enforces 1 active card per student & unique UID) ----
export async function registerRfidCard(params: {
  actor: UserProfile;
  rawUid: string;
  student: Student;
  cardType: CardType;
  notes?: string;
}): Promise<RfidCard> {
  const uid = normalizeUid(params.rawUid);
  if (uid.length < 4 || !/^[A-Z0-9]+$/.test(uid)) {
    throw new Error('Format UID RFID tidak valid (gunakan karakter alfanumerik/heksadesimal, minimal 4 karakter).');
  }

  return await runTransaction(db, async (tx) => {
    const cardRef = doc(db, 'rfid_cards', uid);
    const existingCard = await tx.get(cardRef);
    if (existingCard.exists() && (existingCard.data() as RfidCard).status === 'ACTIVE') {
      throw new Error(`Kartu UID ${uid} sudah aktif terdaftar pada ${(existingCard.data() as RfidCard).studentName}.`);
    }

    // If student already had a different active card, deactivate/mark REPLACED
    if (params.student.activeCardId && params.student.activeCardId !== uid) {
      const oldCardRef = doc(db, 'rfid_cards', params.student.activeCardId);
      const oldSnap = await tx.get(oldCardRef);
      if (oldSnap.exists() && (oldSnap.data() as RfidCard).status === 'ACTIVE') {
        tx.update(oldCardRef, {
          status: 'REPLACED',
          notes: `Diganti oleh kartu baru ${maskCardUid(uid)}`,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const uidMasked = maskCardUid(uid);
    const cardPayload: RfidCard = {
      uid,
      uidMasked,
      studentId: params.student.id,
      studentName: params.student.fullName,
      studentNis: params.student.nis,
      studentClass: params.student.className,
      cardType: params.cardType,
      status: 'ACTIVE',
      registeredBy: params.actor.uid,
      registeredAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      notes: (params.notes || 'Registrasi kartu RFID siswa').slice(0, 300),
    };

    tx.set(cardRef, cardPayload);
    tx.update(doc(db, 'students', params.student.id), {
      activeCardId: uid,
      activeCardUidMasked: uidMasked,
      updatedAt: serverTimestamp(),
    });

    return cardPayload;
  });
}

export async function updateRfidCardStatus(params: {
  actor: UserProfile;
  card: RfidCard;
  status: CardStatus;
  notes?: string;
}): Promise<void> {
  await updateDoc(doc(db, 'rfid_cards', params.card.uid), {
    status: params.status,
    notes: (params.notes || `Status diubah ke ${params.status}`).slice(0, 300),
    updatedAt: serverTimestamp(),
  });
  await logAudit({
    actor: params.actor,
    action: 'UPDATE_CARD_STATUS',
    targetCollection: 'rfid_cards',
    targetId: params.card.uid,
    summary: `Status kartu ${params.card.uidMasked} (${params.card.studentName}) diubah ke ${params.status}`,
  });
}

export async function updateRfidCardDetails(params: {
  actor: UserProfile;
  card: RfidCard;
  cardType: CardType;
  status: CardStatus;
  notes: string;
}): Promise<void> {
  await updateDoc(doc(db, 'rfid_cards', params.card.uid), {
    cardType: params.cardType,
    status: params.status,
    notes: params.notes.trim().slice(0, 300),
    updatedAt: serverTimestamp(),
  });
  await logAudit({
    actor: params.actor,
    action: 'UPDATE_CARD',
    targetCollection: 'rfid_cards',
    targetId: params.card.uid,
    summary: `Memperbarui kartu ${params.card.uidMasked} (${params.card.studentName}): ${params.cardType} · ${params.status}`,
  });
}

// ---- Inventory Stock Adjustment (Atomic) ----
export async function adjustProductStock(params: {
  actor: UserProfile;
  product: Product;
  type: InventoryMoveType;
  quantity: number;
  reason: string;
}): Promise<number> {
  if (params.quantity < 0) throw new Error('Jumlah tidak boleh negatif.');
  const nextStock = await runTransaction(db, async (tx) => {
    const ref = doc(db, 'products', params.product.id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Produk tidak ditemukan.');
    const current = (snap.data() as Product).stock;
    let updated = current;
    if (params.type === 'IN' || params.type === 'RETURN') updated = current + params.quantity;
    else if (params.type === 'OUT' || params.type === 'DAMAGED' || params.type === 'SALE') {
      if (current < params.quantity) throw new Error('Stok tidak mencukupi untuk pengurangan.');
      updated = current - params.quantity;
    } else if (params.type === 'OPNAME_ADJUST') {
      updated = params.quantity;
    }

    tx.update(ref, { stock: updated, updatedAt: serverTimestamp() });
    const movId = sanitizeId('MOV');
    tx.set(doc(db, 'inventory_movements', movId), {
      id: movId,
      productId: params.product.id,
      productName: params.product.name,
      type: params.type,
      quantity: params.quantity,
      stockBefore: current,
      stockAfter: updated,
      reason: params.reason.slice(0, 240),
      actorUid: params.actor.uid,
      actorName: params.actor.displayName,
      createdAt: serverTimestamp(),
    });
    return updated;
  });

  await logAudit({
    actor: params.actor,
    action: 'INVENTORY_ADJUST',
    targetCollection: 'products',
    targetId: params.product.id,
    summary: `${params.type} ${params.quantity} ${params.product.unit} pada ${params.product.name} (akhir: ${nextStock})`,
  });
  return nextStock;
}

// ---- Product & Category CRUD ----
export async function saveProduct(params: {
  actor: UserProfile;
  existingId?: string;
  data: Omit<Product, 'id' | 'updatedAt'>;
}): Promise<string> {
  const id = params.existingId || sanitizeId('PRD');
  const payload = {
    ...params.data,
    id,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'products', id), payload, { merge: Boolean(params.existingId) });
  await logAudit({
    actor: params.actor,
    action: params.existingId ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
    targetCollection: 'products',
    targetId: id,
    summary: `${params.existingId ? 'Memperbarui' : 'Menambahkan'} produk ${params.data.name} (Rp${params.data.price.toLocaleString('id-ID')})`,
  });
  return id;
}

export async function saveCategory(cat: Omit<ProductCategory, 'id'> & { id?: string }): Promise<string> {
  const id = cat.id || sanitizeId('CAT');
  await setDoc(doc(db, 'product_categories', id), { ...cat, id });
  return id;
}

// ---- RFID Devices CRUD ----
export async function saveRfidDevice(device: Omit<RfidDevice, 'updatedAt'>): Promise<void> {
  await setDoc(doc(db, 'rfid_devices', device.deviceId), {
    ...device,
    updatedAt: serverTimestamp(),
  });
}

// ---- Cashier Shifts ----
export async function openCashierShift(actor: UserProfile, deviceId: string, openingCash: number): Promise<CashierShift> {
  const id = sanitizeId('SHF');
  const payload: CashierShift = {
    id,
    cashierUid: actor.uid,
    cashierName: actor.displayName,
    deviceId,
    openingCash: Math.max(0, Math.floor(openingCash)),
    totalTransactions: 0,
    totalWalletSales: 0,
    totalCashSales: 0,
    status: 'OPEN',
    startedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'cashier_shifts', id), payload);
  return { ...payload, startedAt: new Date() };
}

export async function closeCashierShift(params: {
  shift: CashierShift;
  closingCash: number;
  expectedCash: number;
  totalTransactions: number;
  totalWalletSales: number;
  totalCashSales: number;
  notes: string;
}): Promise<void> {
  await updateDoc(doc(db, 'cashier_shifts', params.shift.id), {
    closingCash: Math.max(0, Math.floor(params.closingCash)),
    expectedCash: Math.max(0, Math.floor(params.expectedCash)),
    cashVariance: Math.floor(params.closingCash - params.expectedCash),
    totalTransactions: params.totalTransactions,
    totalWalletSales: params.totalWalletSales,
    totalCashSales: params.totalCashSales,
    status: 'CLOSED',
    notes: params.notes.slice(0, 300),
    endedAt: serverTimestamp(),
  });
}

// ---- Parent Top-Up Request ----
export async function submitTopupRequest(params: {
  actor: UserProfile;
  student: Student;
  amount: number;
  proofNote: string;
}): Promise<void> {
  const id = sanitizeId('TPR');
  await setDoc(doc(db, 'topup_requests', id), {
    id,
    studentId: params.student.id,
    studentName: params.student.fullName,
    parentUid: params.actor.uid,
    parentName: params.actor.displayName,
    amount: Math.floor(params.amount),
    method: 'MANUAL_TRANSFER',
    proofNote: params.proofNote.slice(0, 300),
    status: 'PENDING',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function rejectTopupRequest(actor: UserProfile, req: TopupRequest): Promise<void> {
  await updateDoc(doc(db, 'topup_requests', req.id), {
    status: 'REJECTED',
    reviewedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });
}

// ---- Parental Spending Limits Update ----
export async function updateStudentLimits(params: {
  studentId: string;
  dailySpendingLimit: number;
  weeklySpendingLimit: number;
  monthlySpendingLimit: number;
  perTransactionLimit: number;
  blockedCategories: string[];
}): Promise<void> {
  await updateDoc(doc(db, 'students', params.studentId), {
    dailySpendingLimit: Math.max(0, Math.floor(params.dailySpendingLimit)),
    weeklySpendingLimit: Math.max(0, Math.floor(params.weeklySpendingLimit)),
    monthlySpendingLimit: Math.max(0, Math.floor(params.monthlySpendingLimit)),
    perTransactionLimit: Math.max(0, Math.floor(params.perTransactionLimit)),
    blockedCategories: params.blockedCategories.slice(0, 20),
    updatedAt: serverTimestamp(),
  });
}

export async function updateWalletFreeze(walletId: string, status: 'ACTIVE' | 'FROZEN'): Promise<void> {
  await updateDoc(doc(db, 'wallets', walletId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

// ---- System Settings ----
export async function saveSystemSettings(settings: Omit<SystemSettings, 'updatedAt'>): Promise<void> {
  await setDoc(doc(db, 'system_settings', 'default'), {
    ...settings,
    updatedAt: serverTimestamp(),
  });
}

// ---- Admin User Role Assignment ----
export async function updateUserRole(targetUid: string, role: UserRole, linkedStudentIds?: string[], studentId?: string): Promise<void> {
  const payload: Record<string, unknown> = {
    role,
    updatedAt: serverTimestamp(),
  };
  if (linkedStudentIds) payload.linkedStudentIds = linkedStudentIds.slice(0, 10);
  if (studentId !== undefined) payload.studentId = studentId;
  await updateDoc(doc(db, 'users', targetUid), payload);
}

export async function updateUserDetails(params: {
  targetUid: string;
  displayName: string;
  phone: string;
  role: UserRole;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
  studentId?: string;
  linkedStudentIds?: string[];
}): Promise<void> {
  const payload: Record<string, unknown> = {
    displayName: params.displayName.trim().slice(0, 120),
    phone: params.phone.trim().slice(0, 32),
    role: params.role,
    status: params.status,
    updatedAt: serverTimestamp(),
  };
  if (params.role === 'SISWA') {
    payload.studentId = params.studentId || '';
  }
  if (params.role === 'ORANG_TUA') {
    payload.linkedStudentIds = (params.linkedStudentIds || []).slice(0, 10);
  }
  await updateDoc(doc(db, 'users', params.targetUid), payload);
}

// ---- Explicit One-Time Master Data Bootstrap (triggered only by Admin click, NOT on mount) ----
export async function seedInitialSchoolCatalog(actor: UserProfile): Promise<void> {
  const batch = writeBatch(db);

  const categories: ProductCategory[] = [
    { id: 'CAT-MAKANAN', name: 'Makanan Berat', description: 'Nasi dan lauk sehat harian', sortOrder: 1, active: true },
    { id: 'CAT-ROTI', name: 'Roti & Bakery', description: 'Roti bakar dan kue lembut', sortOrder: 2, active: true },
    { id: 'CAT-MINUMAN', name: 'Minuman', description: 'Susu dan minuman segar', sortOrder: 3, active: true },
    { id: 'CAT-SNACK', name: 'Snack', description: 'Camilan panggang dan gorengan bersih', sortOrder: 4, active: true },
    { id: 'CAT-BUAH', name: 'Buah Potong', description: 'Buah segar siap santap', sortOrder: 5, active: true },
  ];
  for (const c of categories) {
    batch.set(doc(db, 'product_categories', c.id), c, { merge: true });
  }

  const products: Array<Omit<Product, 'updatedAt'>> = [
    {
      id: 'PRD-NASI-01',
      sku: 'MKN-001',
      name: 'Nasi Ayam Kuning',
      categoryId: 'CAT-MAKANAN',
      categoryName: 'Makanan Berat',
      price: 15000,
      costPrice: 10500,
      stock: 42,
      minStock: 10,
      unit: 'porsi',
      imageUrl: SIMKANTIN_IMAGES.nasiAyam,
      description: 'Nasi kuning gurih dengan ayam goreng krispi dan irisan telur dadar.',
      active: true,
    },
    {
      id: 'PRD-ROTI-01',
      sku: 'RTI-001',
      name: 'Roti Bakar Cokelat Keju',
      categoryId: 'CAT-ROTI',
      categoryName: 'Roti & Bakery',
      price: 10000,
      costPrice: 6500,
      stock: 28,
      minStock: 8,
      unit: 'porsi',
      imageUrl: SIMKANTIN_IMAGES.rotiBakar,
      description: 'Roti brioche panggang tebal dengan cokelat lumer dan keju parut.',
      active: true,
    },
    {
      id: 'PRD-MNM-01',
      sku: 'MNM-001',
      name: 'Es Susu Cokelat',
      categoryId: 'CAT-MINUMAN',
      categoryName: 'Minuman',
      price: 8000,
      costPrice: 4800,
      stock: 36,
      minStock: 12,
      unit: 'gelas',
      imageUrl: SIMKANTIN_IMAGES.susuCoklat,
      description: 'Susu segar dingin dengan cokelat murni rendah gula.',
      active: true,
    },
    {
      id: 'PRD-SNK-01',
      sku: 'SNK-001',
      name: 'Risoles Ragout Panggang',
      categoryId: 'CAT-SNACK',
      categoryName: 'Snack',
      price: 5000,
      costPrice: 3000,
      stock: 50,
      minStock: 15,
      unit: 'pcs',
      imageUrl: SIMKANTIN_IMAGES.risolesSnack,
      description: 'Risoles isi ayam lembut berlapis remah krispi keemasan.',
      active: true,
    },
    {
      id: 'PRD-BUA-01',
      sku: 'BUA-001',
      name: 'Cup Buah Tropis Segar',
      categoryId: 'CAT-BUAH',
      categoryName: 'Buah Potong',
      price: 9000,
      costPrice: 5500,
      stock: 7,
      minStock: 10,
      unit: 'cup',
      imageUrl: SIMKANTIN_IMAGES.buahPotong,
      description: 'Potongan mangga harum manis, pepaya segar, dan pisang pilihan.',
      active: true,
    },
  ];
  for (const p of products) {
    batch.set(doc(db, 'products', p.id), { ...p, updatedAt: serverTimestamp() }, { merge: true });
  }

  batch.set(
    doc(db, 'rfid_devices', 'RDR-UTAMA-01'),
    {
      deviceId: 'RDR-UTAMA-01',
      name: 'Kasir Kantin Utama',
      location: 'Kantin Gedung A Lt. 1',
      readerType: 'USB HID 13.56MHz',
      mode: 'USB_HID',
      baudRate: 9600,
      status: 'ONLINE',
      active: true,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  batch.set(
    doc(db, 'system_settings', 'default'),
    {
      schoolName: 'SD Islam Al Ikhlas',
      canteenName: 'Kantin Digital Al Ikhlas',
      operatingHours: '07:00 – 15:00 WIB',
      minTopupAmount: 10000,
      maxTopupAmount: 500000,
      maxDailyLimitPolicy: 50000,
      lowBalanceThreshold: 15000,
      allowCashOffline: true,
      requirePinAboveAmount: 30000,
      topupPresets: [10000, 20000, 50000, 100000],
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();
  await logAudit({
    actor: actor,
    action: 'BOOTSTRAP_CATALOG',
    targetCollection: 'products',
    targetId: 'initial',
    summary: 'Inisialisasi kategori, 5 menu awal, perangkat reader utama, dan pengaturan kantin.',
  });
}

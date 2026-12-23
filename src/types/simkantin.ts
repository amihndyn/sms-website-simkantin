export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN_KANTIN'
  | 'KASIR'
  | 'GUDANG'
  | 'BENDAHARA'
  | 'SISWA'
  | 'ORANG_TUA';

export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export type CardStatus =
  | 'UNREGISTERED'
  | 'ACTIVE'
  | 'BLOCKED'
  | 'LOST'
  | 'DAMAGED'
  | 'REPLACED'
  | 'INACTIVE';

export type CardType = 'MIFARE_CLASSIC' | 'MIFARE_DESFIRE' | 'EM4100' | 'OTHER';

export type RfidSource = 'USB_HID' | 'USB_SERIAL' | 'ESP32_GATEWAY';

export interface RFIDScanEvent {
  uid: string;
  deviceId: string;
  timestamp: number;
  source: RfidSource;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  mustChangePassword?: boolean;
  studentId?: string;
  linkedStudentIds?: string[];
  phone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Student {
  id: string;
  nis: string;
  fullName: string;
  className: string;
  gender?: 'L' | 'P';
  userUid?: string;
  parentUids?: string[];
  activeCardId?: string;
  activeCardUidMasked?: string;
  dailySpendingLimit: number;
  weeklySpendingLimit?: number;
  monthlySpendingLimit?: number;
  perTransactionLimit?: number;
  blockedCategories?: string[];
  status: 'ACTIVE' | 'INACTIVE' | 'GRADUATED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RfidCard {
  uid: string;
  uidMasked: string;
  studentId: string;
  studentName: string;
  studentNis?: string;
  studentClass?: string;
  cardType: CardType;
  status: CardStatus;
  registeredBy: string;
  registeredAt?: unknown;
  updatedAt?: unknown;
  notes?: string;
}

export interface RfidDevice {
  deviceId: string;
  name: string;
  location: string;
  readerType?: string;
  mode: RfidSource;
  baudRate?: number;
  status: 'ONLINE' | 'OFFLINE' | 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  active: boolean;
  lastSeenAt?: unknown;
  updatedAt?: unknown;
}

export interface Wallet {
  walletId: string;
  studentId: string;
  studentName?: string;
  balance: number;
  dailySpendingLimit: number;
  spentToday?: number;
  lastSpentDate?: string;
  status: 'ACTIVE' | 'FROZEN' | 'BLOCKED';
  updatedAt?: unknown;
}

export type WalletTxType = 'TOP_UP' | 'PURCHASE' | 'REFUND' | 'ADJUSTMENT' | 'REVERSAL';

export interface WalletTransaction {
  id: string;
  walletId: string;
  studentId: string;
  studentName?: string;
  type: WalletTxType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string;
  idempotencyKey?: string;
  description?: string;
  actorUid: string;
  actorName?: string;
  createdAt?: unknown;
}

export interface TopupRequest {
  id: string;
  studentId: string;
  studentName?: string;
  parentUid: string;
  parentName?: string;
  amount: number;
  method: 'MANUAL_TRANSFER' | 'CASHIER' | 'PAYMENT_GATEWAY';
  proofNote?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductCategory {
  id: string;
  name: string;
  description?: string;
  sortOrder?: number;
  active: boolean;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName?: string;
  price: number;
  costPrice?: number;
  stock: number;
  minStock: number;
  unit: string;
  imageUrl?: string;
  description?: string;
  expiryDate?: string;
  active: boolean;
  updatedAt?: unknown;
}

export type InventoryMoveType = 'IN' | 'OUT' | 'SALE' | 'DAMAGED' | 'RETURN' | 'OPNAME_ADJUST';

export interface InventoryMovement {
  id: string;
  productId: string;
  productName?: string;
  type: InventoryMoveType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  reason?: string;
  referenceId?: string;
  actorUid: string;
  actorName?: string;
  createdAt?: unknown;
}

export interface SaleItem {
  productId: string;
  sku: string;
  name: string;
  categoryId: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface Sale {
  id: string;
  receiptNumber: string;
  idempotencyKey: string;
  studentId?: string;
  studentName?: string;
  studentNis?: string;
  studentClass?: string;
  cardUidMasked?: string;
  cashierUid: string;
  cashierName?: string;
  shiftId?: string;
  deviceId?: string;
  paymentMethod: 'WALLET_RFID' | 'CASH';
  items?: SaleItem[];
  subtotal: number;
  discount?: number;
  total: number;
  balanceBefore?: number;
  balanceAfter?: number;
  status: 'COMPLETED' | 'REFUNDED' | 'REVERSED';
  createdAt?: unknown;
}

export interface CashierShift {
  id: string;
  cashierUid: string;
  cashierName: string;
  deviceId?: string;
  openingCash: number;
  closingCash?: number;
  expectedCash?: number;
  cashVariance?: number;
  totalTransactions?: number;
  totalWalletSales?: number;
  totalCashSales?: number;
  status: 'OPEN' | 'CLOSED';
  notes?: string;
  startedAt?: unknown;
  endedAt?: unknown;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  studentId?: string;
  category: 'SALE' | 'TOP_UP' | 'LOW_BALANCE' | 'CARD_BLOCKED' | 'CARD_REPLACED' | 'LIMIT_REACHED' | 'SYSTEM';
  title: string;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface SystemSettings {
  schoolName: string;
  canteenName: string;
  operatingHours?: string;
  minTopupAmount: number;
  maxTopupAmount: number;
  maxDailyLimitPolicy: number;
  lowBalanceThreshold?: number;
  allowCashOffline?: boolean;
  requirePinAboveAmount?: number;
  topupPresets?: number[];
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  targetCollection: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export type AppRoute =
  | 'dashboard'
  | 'pos'
  | 'rfid_cards'
  | 'rfid_devices'
  | 'rfid_test'
  | 'students'
  | 'wallets'
  | 'topup'
  | 'products'
  | 'inventory'
  | 'transactions'
  | 'shifts'
  | 'reports'
  | 'users'
  | 'settings'
  | 'architecture'
  | 'student_portal'
  | 'parent_portal';

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN_KANTIN: 'Admin Kantin',
  KASIR: 'Kasir',
  GUDANG: 'Petugas Gudang',
  BENDAHARA: 'Kepala Sekolah / Bendahara',
  SISWA: 'Siswa',
  ORANG_TUA: 'Orang Tua / Wali',
};

import React, { useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  CreditCard,
  Radio,
  ScanLine,
  Users,
  Wallet,
  ArrowUpCircle,
  UtensilsCrossed,
  Boxes,
  ReceiptText,
  Clock,
  BarChart3,
  Shield,
  Settings,
  Layers,
  GraduationCap,
  HeartHandshake,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Wifi,
  WifiOff,
  MailWarning,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, type AppRoute, type UserRole } from '../../types/simkantin';
import { Modal, useToast } from '../ui/Primitives';

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
  group: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR', 'GUDANG', 'BENDAHARA'], group: 'Utama' },
  { id: 'pos', label: 'POS Kasir', icon: ShoppingCart, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR'], group: 'Utama' },
  { id: 'student_portal', label: 'Portal Siswa', icon: GraduationCap, roles: ['SISWA', 'SUPER_ADMIN'], group: 'Portal' },
  { id: 'parent_portal', label: 'Portal Orang Tua', icon: HeartHandshake, roles: ['ORANG_TUA', 'SUPER_ADMIN'], group: 'Portal' },

  { id: 'rfid_cards', label: 'Kartu RFID', icon: CreditCard, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR'], group: 'RFID & Hardware' },
  { id: 'rfid_devices', label: 'Perangkat Reader', icon: Radio, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN'], group: 'RFID & Hardware' },
  { id: 'rfid_test', label: 'Uji Reader RFID', icon: ScanLine, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR'], group: 'RFID & Hardware' },

  { id: 'students', label: 'Data Siswa', icon: Users, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'BENDAHARA'], group: 'Keuangan & Wallet' },
  { id: 'wallets', label: 'Student Wallet', icon: Wallet, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'BENDAHARA', 'KASIR'], group: 'Keuangan & Wallet' },
  { id: 'topup', label: 'Top-Up Saldo', icon: ArrowUpCircle, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR', 'BENDAHARA'], group: 'Keuangan & Wallet' },

  { id: 'products', label: 'Produk & Menu', icon: UtensilsCrossed, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'GUDANG'], group: 'Operasional' },
  { id: 'inventory', label: 'Stok & Inventaris', icon: Boxes, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'GUDANG'], group: 'Operasional' },
  { id: 'transactions', label: 'Riwayat Transaksi', icon: ReceiptText, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR', 'BENDAHARA'], group: 'Operasional' },
  { id: 'shifts', label: 'Shift Kasir', icon: Clock, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR', 'BENDAHARA'], group: 'Operasional' },
  { id: 'reports', label: 'Laporan & Analitik', icon: BarChart3, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'BENDAHARA'], group: 'Operasional' },

  { id: 'users', label: 'Akun & Peran', icon: Shield, roles: ['SUPER_ADMIN'], group: 'Sistem' },
  { id: 'settings', label: 'Pengaturan', icon: Settings, roles: ['SUPER_ADMIN'], group: 'Sistem' },
  { id: 'architecture', label: 'Arsitektur Sistem', icon: Layers, roles: ['SUPER_ADMIN', 'ADMIN_KANTIN', 'BENDAHARA'], group: 'Sistem' },
];

export function AppShell({
  route,
  onNavigate,
  children,
}: {
  route: AppRoute;
  onNavigate: (r: AppRoute) => void;
  children: React.ReactNode;
}) {
  const { user, profile, isOnline, signOut, resendVerification, changePassword, refreshProfile } = useAuth();
  const { pushToast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwModal, setPwModal] = useState(false);
  const [newPass, setNewPass] = useState('');

  const role: UserRole = profile?.role || 'ORANG_TUA';
  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));
  const groups = Array.from(new Set(visibleItems.map((i) => i.group)));
  const currentItem = NAV_ITEMS.find((i) => i.id === route);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) return;
    try {
      await changePassword(newPass);
      pushToast('success', 'Kata sandi diperbarui');
      setPwModal(false);
      setNewPass('');
    } catch (err) {
      pushToast('error', 'Gagal mengganti kata sandi', err instanceof Error ? err.message : undefined);
    }
  };

  const renderNav = (onSelect?: () => void) => (
    <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
      {groups.map((grp) => (
        <div key={grp}>
          {!collapsed && (
            <p className="px-3 mb-1.5 text-[11px] font-medium text-[#F5F0E6]/50">
              {grp}
            </p>
          )}
          <div className="space-y-0.5">
            {visibleItems
              .filter((i) => i.group === grp)
              .map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      onSelect?.();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#C6A66B] text-[#1B2D4D]'
                        : 'text-[#F5F0E6]/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F0E6] flex text-[#30343B]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col bg-[#243B64] text-white shrink-0 transition-[width] duration-200 border-r border-[#1B2D4D] no-print ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          {!collapsed ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#C6A66B] text-[#1B2D4D] flex items-center justify-center font-display font-bold shrink-0">
                S
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm leading-none text-white truncate">SIMKANTIN</p>
                <p className="text-[10px] text-[#F5F0E6]/70 mt-1 truncate">SD Islam Al Ikhlas</p>
              </div>
            </div>
          ) : (
            <div className="w-8 h-8 mx-auto rounded-lg bg-[#C6A66B] text-[#1B2D4D] flex items-center justify-center font-display font-bold">
              S
            </div>
          )}
        </div>

        {renderNav()}

        <div className="p-3 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs text-[#F5F0E6]/75 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <><ChevronLeft className="w-4 h-4" /><span>Ringkas Sidebar</span></>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-[#1B2D4D]/55" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#243B64] text-white flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <span className="font-display font-bold text-sm">SIMKANTIN</span>
              <button type="button" onClick={() => setMobileOpen(false)} className="p-1 text-white/80 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#EAE2D3] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#243B64] hover:bg-[#F2F3F5] rounded-lg cursor-pointer"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#646A75] hidden sm:inline whitespace-nowrap">SIMKANTIN</span>
              <span className="text-[#646A75] hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-[#243B64] truncate">
                {currentItem?.label || 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className={`hidden sm:flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${isOnline ? 'text-[#243B64]' : 'text-[#A63A3A]'}`}>
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </div>

            <div className="h-5 w-px bg-[#EAE2D3] hidden sm:block" />

            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-semibold text-[#30343B] leading-tight truncate max-w-[160px]">
                  {profile?.displayName || user?.email}
                </p>
                <p className="text-[11px] text-[#A6864C] font-medium leading-tight">
                  {ROLE_LABELS[role]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwModal(true)}
                title="Ganti Kata Sandi"
                className="p-2 text-[#646A75] hover:text-[#243B64] hover:bg-[#F2F3F5] rounded-lg transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Keluar"
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#243B64] border border-[#D9DCE2] hover:bg-[#F2F3F5] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-[#FDF5F5] border-b border-[#A63A3A]/25 px-6 py-2.5 text-xs text-[#A63A3A] flex items-center gap-2 no-print">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Koneksi internet terputus. Pembayaran menggunakan saldo wallet RFID dinonaktifkan sementara demi keamanan saldo siswa.</span>
          </div>
        )}

        {user && !user.emailVerified && (
          <div className="bg-[#F3ECDD] border-b border-[#C6A66B]/40 px-6 py-2.5 text-xs text-[#30343B] flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2">
              <MailWarning className="w-4 h-4 text-[#A6864C] shrink-0" />
              <span>
                {user.email?.toLowerCase() === 'amihndyn@gmail.com'
                  ? 'Verifikasi email Anda untuk mengaktifkan akses Super Admin secara otomatis. Klik tautan di inbox/spam lalu tekan "Saya Sudah Verifikasi".'
                  : 'Email Anda belum terverifikasi. Verifikasi diperlukan untuk akses penuh keamanan akun.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await resendVerification();
                    pushToast('info', 'Email verifikasi dikirim', 'Periksa kotak masuk atau folder spam Anda.');
                  } catch {
                    pushToast('error', 'Gagal mengirim verifikasi');
                  }
                }}
                className="text-xs font-semibold text-[#243B64] hover:underline cursor-pointer"
              >
                Kirim Ulang
              </button>
              <span className="text-[#646A75]">·</span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await refreshProfile();
                    pushToast('info', 'Status akun diperiksa', 'Jika email sudah terverifikasi, hak akses langsung diperbarui.');
                  } catch {
                    pushToast('error', 'Gagal memeriksa status verifikasi');
                  }
                }}
                className="text-xs font-medium text-[#A6864C] hover:underline cursor-pointer"
              >
                Saya Sudah Verifikasi
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 overflow-x-hidden">
          {children}
        </main>
      </div>

      <Modal open={pwModal || Boolean(profile?.mustChangePassword)} title="Ganti Kata Sandi" subtitle={profile?.mustChangePassword ? 'Demi keamanan, silakan ganti kata sandi sementara Anda.' : 'Masukkan kata sandi baru minimal 6 karakter.'} onClose={() => { if (!profile?.mustChangePassword) setPwModal(false); }}>
        <form onSubmit={handlePasswordChange} className="space-y-4">
          <input
            type="password"
            required
            minLength={6}
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            placeholder="Kata sandi baru"
            className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64]"
          />
          <div className="flex justify-end gap-2">
            {!profile?.mustChangePassword && (
              <button type="button" onClick={() => setPwModal(false)} className="px-4 py-2 text-xs font-medium text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">
                Batal
              </button>
            )}
            <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg hover:bg-[#1B2D4D] cursor-pointer">
              Simpan Kata Sandi
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

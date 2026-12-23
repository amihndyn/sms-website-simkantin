import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User, ShieldCheck, CreditCard, BarChart3, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { SIMKANTIN_IMAGES } from '../../lib/images';
import { SafeImage } from '../ui/Primitives';

export function LoginPage() {
  const { signIn, register, authError, clearError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [requestedRole, setRequestedRole] = useState<'ORANG_TUA' | 'SISWA'>('ORANG_TUA');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        await register(email, password, displayName, requestedRole);
      }
    } catch {
      // handled in AuthContext state
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Brand Showcase */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#243B64] flex-col justify-between p-12 text-white">
        <SafeImage
          src={SIMKANTIN_IMAGES.heroCounter}
          alt="Kantin Digital SD Islam Al Ikhlas"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1B2D4D]/95 via-[#243B64]/75 to-[#1B2D4D]/60" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#C6A66B] text-[#1B2D4D] flex items-center justify-center font-bold text-lg font-display">
              S
            </div>
            <div>
              <p className="font-display font-bold text-lg tracking-tight leading-none text-white">SIMKANTIN</p>
              <p className="text-xs text-[#F5F0E6]/80 mt-1">SD Islam Al Ikhlas</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg my-auto py-12">
          <p className="text-xs font-medium tracking-wider text-[#C6A66B] mb-3">
            Sistem Manajemen Kantin Digital
          </p>
          <h1 className="font-display text-3xl xl:text-4xl font-semibold leading-tight text-white">
            Transaksi cashless aman dan tertib dengan kartu RFID siswa.
          </h1>
          <p className="text-sm text-[#F5F0E6]/85 mt-4 leading-relaxed">
            Terintegrasi langsung dengan saldo uang saku internal, batas pengeluaran orang tua, kontrol stok inventaris, dan laporan keuangan otomatis.
          </p>

          <div className="mt-10 pt-8 border-t border-white/15 grid grid-cols-3 gap-6">
            <div>
              <CreditCard className="w-4 h-4 text-[#C6A66B] mb-2" />
              <p className="text-xs font-medium text-white">Reader Multi-Mode</p>
              <p className="text-[11px] text-[#F5F0E6]/70 mt-0.5">USB HID, Serial, ESP32</p>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-[#C6A66B] mb-2" />
              <p className="text-xs font-medium text-white">Ledger Immutable</p>
              <p className="text-[11px] text-[#F5F0E6]/70 mt-0.5">Saldo tersimpan di server</p>
            </div>
            <div>
              <BarChart3 className="w-4 h-4 text-[#C6A66B] mb-2" />
              <p className="text-xs font-medium text-white">7 Peran Terpadu</p>
              <p className="text-[11px] text-[#F5F0E6]/70 mt-0.5">Admin hingga Orang Tua</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#F5F0E6]/65">
          © {new Date().getFullYear()} Kantin Digital SD Islam Al Ikhlas
        </p>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-[#EAE2D3] rounded-xl p-7 sm:p-9 shadow-sm">
          <div className="lg:hidden mb-6 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#243B64] text-[#C6A66B] flex items-center justify-center font-bold font-display">
              S
            </div>
            <div>
              <p className="font-display font-bold text-base text-[#243B64] leading-none">SIMKANTIN</p>
              <p className="text-[11px] text-[#646A75] mt-0.5">SD Islam Al Ikhlas</p>
            </div>
          </div>

          <h2 className="font-display text-2xl font-semibold text-[#243B64]">
            {mode === 'login' ? 'Masuk ke SIMKANTIN' : 'Daftar Akun Portal'}
          </h2>
          <p className="text-xs text-[#646A75] mt-1.5 leading-relaxed">
            {mode === 'login'
              ? 'Gunakan akun Email dan Kata Sandi untuk seluruh peran (Admin, Kasir, Gudang, Bendahara, Siswa, dan Orang Tua).'
              : 'Buat akun Orang Tua atau Siswa. Peran petugas kantin dan admin ditetapkan oleh Super Admin.'}
          </p>

          <div className="mt-6 flex items-center gap-1 p-1 bg-[#F2F3F5] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                clearError();
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646A75] hover:text-[#243B64]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                clearError();
              }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646A75] hover:text-[#243B64]'
              }`}
            >
              Daftar Akun Baru
            </button>
          </div>

          {authError && (
            <div className="mt-4 p-3 rounded-lg bg-[#FDF5F5] border border-[#A63A3A]/30 flex items-start gap-2.5 text-xs text-[#A63A3A]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1.5">Nama Lengkap</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#646A75] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Hendra Wijaya"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64] bg-white text-[#30343B]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1.5">Alamat Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#646A75] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@domain.sch.id"
                  autoComplete="email"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64] bg-white text-[#30343B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1.5">Kata Sandi</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#646A75] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full pl-9 pr-10 py-2.5 text-sm border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64] bg-white text-[#30343B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#646A75] hover:text-[#243B64] cursor-pointer"
                  aria-label="Tampilkan kata sandi"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1.5">Jenis Akun</label>
                <select
                  value={requestedRole}
                  onChange={(e) => setRequestedRole(e.target.value as 'ORANG_TUA' | 'SISWA')}
                  className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64] bg-white text-[#30343B]"
                >
                  <option value="ORANG_TUA">Orang Tua / Wali Murid</option>
                  <option value="SISWA">Siswa</option>
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-[#243B64] hover:bg-[#1B2D4D] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              {submitting
                ? 'Memproses...'
                : mode === 'login'
                ? 'Masuk ke Dashboard'
                : 'Buat Akun'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#F2F3F5] text-[11px] text-[#646A75] leading-relaxed">
            <p className="font-medium text-[#30343B]">Catatan Autentikasi Firebase</p>
            <p className="mt-1">
              Login menggunakan Firebase Email & Password tanpa Google Sign-In. Pastikan metode Email/Password sudah diaktifkan di Firebase Console Anda. Untuk akun demo 7 peran di lingkungan development, jalankan script <span className="font-mono text-[#243B64]">scripts/seed-accounts.ts</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

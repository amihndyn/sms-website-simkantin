import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppErrorBoundary, ToastProvider, useToast } from './components/ui/Primitives';
import { LoginPage } from './components/auth/LoginPage';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './components/views/DashboardView';
import { PosView } from './components/views/PosView';
import { RfidCardsView, RfidDevicesView, RfidTestView } from './components/views/RfidView';
import { StudentsView, TopupView, WalletsView } from './components/views/StudentsAndWalletsView';
import { InventoryView, ProductsView } from './components/views/ProductsAndInventoryView';
import { ShiftsView, TransactionsView } from './components/views/TransactionsAndShiftsView';
import { ArchitectureView, ReportsView, SettingsView, UsersView } from './components/views/ReportsUsersSettingsView';
import { ParentPortalView, StudentPortalView } from './components/views/PortalsView';
import { fetchAllStaffData } from './services/firestoreService';
import type {
  AppRoute,
  CashierShift,
  InventoryMovement,
  Product,
  ProductCategory,
  RfidCard,
  RfidDevice,
  Sale,
  Student,
  SystemSettings,
  TopupRequest,
  Wallet,
  WalletTransaction,
} from './types/simkantin';

function SimkantinWorkspace() {
  const { user, profile, loading } = useAuth();
  const { pushToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [dataLoading, setDataLoading] = useState(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [cards, setCards] = useState<RfidCard[]>([]);
  const [devices, setDevices] = useState<RfidDevice[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [walletTx, setWalletTx] = useState<WalletTransaction[]>([]);
  const [inventoryMoves, setInventoryMoves] = useState<InventoryMovement[]>([]);
  const [shifts, setShifts] = useState<CashierShift[]>([]);
  const [topupRequests, setTopupRequests] = useState<TopupRequest[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const isStaff =
    profile &&
    ['SUPER_ADMIN', 'ADMIN_KANTIN', 'KASIR', 'GUDANG', 'BENDAHARA'].includes(profile.role);

  useEffect(() => {
    if (!profile) return;
    if (profile.role === 'SISWA') setRoute('student_portal');
    else if (profile.role === 'ORANG_TUA') setRoute('parent_portal');
    else if (profile.role === 'KASIR') setRoute('pos');
    else if (profile.role === 'GUDANG') setRoute('inventory');
    else setRoute('dashboard');
  }, [profile?.role]);

  const refreshData = useCallback(async () => {
    if (!user || !isStaff) return;
    setDataLoading(true);
    try {
      const res = await fetchAllStaffData();
      setStudents(res.students);
      setCards(res.cards);
      setDevices(res.devices);
      setWallets(res.wallets);
      setCategories(res.categories);
      setProducts(res.products);
      setSales(res.sales);
      setWalletTx(res.walletTx);
      setInventoryMoves(res.inventoryMoves);
      setShifts(res.shifts);
      setTopupRequests(res.topupRequests);
      setSettings(res.settings);
    } catch (err) {
      pushToast('error', 'Sebagian data belum dapat dimuat', err instanceof Error ? err.message : undefined);
    } finally {
      setDataLoading(false);
    }
  }, [user, isStaff, pushToast]);

  useEffect(() => {
    if (user && isStaff) {
      void refreshData();
    }
  }, [user, isStaff, refreshData]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#243B64] text-[#C6A66B] font-display font-bold text-lg flex items-center justify-center mx-auto">
            S
          </div>
          <p className="text-xs text-[#646A75]">Memuat SIMKANTIN SD Islam Al Ikhlas...</p>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <LoginPage />;
  }

  const activeShift = shifts.find((s) => s.status === 'OPEN' && s.cashierUid === profile.uid) || null;

  return (
    <AppShell route={route} onNavigate={setRoute}>
      {route === 'dashboard' && (
        <DashboardView
          profile={profile}
          students={students}
          wallets={wallets}
          products={products}
          categories={categories}
          sales={sales}
          walletTx={walletTx}
          onNavigate={setRoute}
          onRefresh={refreshData}
          loading={dataLoading}
        />
      )}
      {route === 'pos' && (
        <PosView
          profile={profile}
          products={products}
          categories={categories}
          activeShift={activeShift}
          onSaleCompleted={refreshData}
        />
      )}
      {route === 'rfid_cards' && (
        <RfidCardsView profile={profile} cards={cards} students={students} onRefresh={refreshData} />
      )}
      {route === 'rfid_devices' && (
        <RfidDevicesView devices={devices} onRefresh={refreshData} />
      )}
      {route === 'rfid_test' && <RfidTestView />}
      {route === 'students' && (
        <StudentsView profile={profile} students={students} wallets={wallets} onRefresh={refreshData} />
      )}
      {route === 'wallets' && (
        <WalletsView profile={profile} wallets={wallets} walletTx={walletTx} onRefresh={refreshData} />
      )}
      {route === 'topup' && (
        <TopupView
          profile={profile}
          students={students}
          wallets={wallets}
          topupRequests={topupRequests}
          settings={settings}
          onRefresh={refreshData}
        />
      )}
      {route === 'products' && (
        <ProductsView profile={profile} products={products} categories={categories} onRefresh={refreshData} />
      )}
      {route === 'inventory' && (
        <InventoryView profile={profile} products={products} movements={inventoryMoves} onRefresh={refreshData} />
      )}
      {route === 'transactions' && (
        <TransactionsView profile={profile} sales={sales} onRefresh={refreshData} />
      )}
      {route === 'shifts' && (
        <ShiftsView profile={profile} shifts={shifts} sales={sales} activeShift={activeShift} onRefresh={refreshData} />
      )}
      {route === 'reports' && (
        <ReportsView students={students} wallets={wallets} products={products} sales={sales} walletTx={walletTx} />
      )}
      {route === 'users' && <UsersView students={students} />}
      {route === 'settings' && <SettingsView settings={settings} onRefresh={refreshData} />}
      {route === 'architecture' && <ArchitectureView />}
      {route === 'student_portal' && <StudentPortalView profile={profile} />}
      {route === 'parent_portal' && <ParentPortalView profile={profile} />}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <SimkantinWorkspace />
        </AuthProvider>
      </ToastProvider>
    </AppErrorBoundary>
  );
}

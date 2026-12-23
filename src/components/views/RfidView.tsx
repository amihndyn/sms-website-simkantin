import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, Plus, Radio, ScanLine, ShieldAlert, Usb, Cable, Send, Edit3 } from 'lucide-react';
import { auth } from '../../lib/firebase';
import {
  RFIDGatewayAdapter,
  RFIDHIDAdapter,
  RFIDSerialAdapter,
} from '../../lib/rfidAdapters';
import {
  lookupRfidCard,
  registerRfidCard,
  saveRfidDevice,
  updateRfidCardDetails,
  updateRfidCardStatus,
} from '../../services/firestoreService';
import { formatDateTime, normalizeUid } from '../../lib/format';
import type {
  CardStatus,
  CardType,
  RfidCard,
  RfidDevice,
  RfidSource,
  Student,
  UserProfile,
} from '../../types/simkantin';
import { Modal, StatusText, useToast } from '../ui/Primitives';

const CARD_STATUS_LABEL: Record<CardStatus, string> = {
  UNREGISTERED: 'Belum Terdaftar',
  ACTIVE: 'Aktif',
  BLOCKED: 'Terblokir',
  LOST: 'Hilang',
  DAMAGED: 'Rusak',
  REPLACED: 'Diganti',
  INACTIVE: 'Tidak Aktif',
};

export function RfidCardsView({
  profile,
  cards,
  students,
  onRefresh,
}: {
  profile: UserProfile;
  cards: RfidCard[];
  students: Student[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<RfidCard | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [uidInput, setUidInput] = useState('');
  const [cardType, setCardType] = useState<CardType>('MIFARE_DESFIRE');
  const [cardStatus, setCardStatus] = useState<CardStatus>('ACTIVE');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // HID capture inside registration modal
  useEffect(() => {
    if (!modalOpen) return;
    const hid = new RFIDHIDAdapter('REG-HID', {
      onScan: (ev) => {
        setUidInput(ev.uid);
        pushToast('info', 'UID Kartu Tertangkap', ev.uid);
      },
    });
    hid.start();
    return () => hid.stop();
  }, [modalOpen, pushToast]);

  const filtered = cards.filter((c) => {
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.studentName.toLowerCase().includes(q) ||
      (c.studentNis || '').toLowerCase().includes(q) ||
      c.uid.toLowerCase().includes(q)
    );
  });

  const openRegisterModal = () => {
    setEditingCard(null);
    setSelectedStudentId('');
    setUidInput('');
    setCardType('MIFARE_DESFIRE');
    setCardStatus('ACTIVE');
    setNotes('');
    setModalOpen(true);
  };

  const openEditCard = (card: RfidCard) => {
    setEditingCard(card);
    setSelectedStudentId(card.studentId);
    setUidInput(card.uid);
    setCardType(card.cardType);
    setCardStatus(card.status);
    setNotes(card.notes || '');
    setModalOpen(true);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingCard) {
        await updateRfidCardDetails({ actor: profile, card: editingCard, cardType, status: cardStatus, notes });
        pushToast('success', 'Kartu RFID diperbarui', `${editingCard.studentName} · ${editingCard.uidMasked}`);
      } else {
        const student = students.find((s) => s.id === selectedStudentId);
        if (!student) {
          pushToast('error', 'Pilih siswa terlebih dahulu');
          setSubmitting(false);
          return;
        }
        await registerRfidCard({ actor: profile, rawUid: uidInput, student, cardType, notes });
        pushToast('success', 'Kartu RFID terdaftar', `${student.fullName} terhubung ke kartu ${normalizeUid(uidInput)}`);
      }
      setModalOpen(false);
      setEditingCard(null);
      setUidInput('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      pushToast('error', editingCard ? 'Gagal memperbarui kartu' : 'Gagal mendaftarkan kartu', err instanceof Error ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatus = async (card: RfidCard, status: CardStatus) => {
    try {
      await updateRfidCardStatus({ actor: profile, card, status });
      pushToast('success', `Status diubah ke ${CARD_STATUS_LABEL[status]}`, card.studentName);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal mengubah status kartu', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">Manajemen Kartu RFID Siswa</h2>
          <p className="text-xs text-[#646A75] mt-0.5">
            Saldo disimpan di server Firebase, bukan pada chip RFID. Satu kartu aktif hanya terhubung pada satu siswa.
          </p>
        </div>
        {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
          <button
            type="button"
            onClick={openRegisterModal}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white hover:bg-[#1B2D4D] rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Registrasi / Ganti Kartu</span>
          </button>
        )}
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl p-4 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama siswa, NIS, atau UID..."
          className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64]"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-[#D9DCE2] rounded-lg bg-white"
        >
          <option value="ALL">Semua Status</option>
          {Object.entries(CARD_STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#F2F3F5] text-[11px] font-medium text-[#646A75] bg-[#FAF9F6]">
              <th className="py-3 px-4">UID (Disamarkan)</th>
              <th className="py-3 px-4">Siswa</th>
              <th className="py-3 px-4">Jenis Kartu</th>
              <th className="py-3 px-4">Tanggal Registrasi</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F3F5] text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[#646A75]">
                  Belum ada kartu RFID terdaftar.
                </td>
              </tr>
            ) : (
              filtered.map((card) => (
                <tr key={card.uid} className="hover:bg-[#FAF9F6]">
                  <td className="py-3 px-4 font-mono text-[#243B64]">{card.uidMasked}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#30343B]">{card.studentName}</p>
                    <p className="text-[11px] text-[#646A75]">{card.studentNis || '—'} · {card.studentClass || '—'}</p>
                  </td>
                  <td className="py-3 px-4 text-[#646A75]">{card.cardType.replace('_', ' ')}</td>
                  <td className="py-3 px-4 text-[#646A75]">{formatDateTime(card.registeredAt)}</td>
                  <td className="py-3 px-4">
                    <StatusText
                      label={CARD_STATUS_LABEL[card.status]}
                      tone={card.status === 'ACTIVE' ? 'navy' : card.status === 'REPLACED' ? 'gold' : 'crimson'}
                    />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                    {(profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_KANTIN') && (
                      <>
                        <button type="button" onClick={() => openEditCard(card)} className="inline-flex items-center gap-1 text-[11px] font-medium text-[#243B64] hover:underline cursor-pointer">
                          <Edit3 className="w-3 h-3" />Edit
                        </button>
                        {card.status === 'ACTIVE' && (
                          <>
                            <button type="button" onClick={() => void handleStatus(card, 'BLOCKED')} className="text-[11px] font-medium text-[#A63A3A] hover:underline cursor-pointer">
                              Blokir
                            </button>
                            <button type="button" onClick={() => void handleStatus(card, 'LOST')} className="text-[11px] font-medium text-[#A6864C] hover:underline cursor-pointer">
                              Lapor Hilang
                            </button>
                          </>
                        )}
                        {(card.status === 'BLOCKED' || card.status === 'INACTIVE') && (
                          <button type="button" onClick={() => void handleStatus(card, 'ACTIVE')} className="text-[11px] font-medium text-[#243B64] hover:underline cursor-pointer">
                            Aktifkan
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        title={editingCard ? 'Edit Kartu RFID' : 'Registrasi / Penggantian Kartu RFID'}
        subtitle={editingCard ? `Memperbarui detail kartu ${editingCard.uidMasked} milik ${editingCard.studentName}.` : 'Tempelkan kartu pada USB HID reader atau masukkan UID secara manual. Kartu lama siswa akan otomatis ditandai Diganti.'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleRegister} className="space-y-4">
          {!editingCard && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1">Pilih Siswa</label>
                <select required value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
                  <option value="">-- Pilih Siswa --</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.fullName} ({s.nis} · {s.className})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#30343B] mb-1">UID Kartu RFID</label>
                <input
                  type="text"
                  required
                  data-rfid-capture="true"
                  value={uidInput}
                  onChange={(e) => setUidInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: 04A1B2C3D4"
                  className="w-full px-3 py-2.5 text-sm font-mono border border-[#D9DCE2] rounded-lg focus:outline-none focus:border-[#243B64]"
                />
              </div>
            </>
          )}
          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1">Jenis Kartu</label>
            <select value={cardType} onChange={(e) => setCardType(e.target.value as CardType)} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
              <option value="MIFARE_DESFIRE">MIFARE DESFire (Direkomendasikan · Kriptografis)</option>
              <option value="MIFARE_CLASSIC">MIFARE Classic 13.56MHz</option>
              <option value="EM4100">EM4100 125kHz</option>
              <option value="OTHER">Lainnya</option>
            </select>
          </div>
          {editingCard && (
            <div>
              <label className="block text-xs font-medium text-[#30343B] mb-1">Status Kartu</label>
              <select value={cardStatus} onChange={(e) => setCardStatus(e.target.value as CardStatus)} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
                {Object.entries(CARD_STATUS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#30343B] mb-1">Catatan</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Kartu baru / pengganti kartu hilang" className="w-full px-3 py-2 text-sm border border-[#D9DCE2] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">Batal</button>
            <button type="submit" disabled={submitting} className="px-5 py-2 text-xs font-semibold bg-[#243B64] text-white rounded-lg hover:bg-[#1B2D4D] cursor-pointer disabled:opacity-60">
              {submitting ? 'Menyimpan...' : editingCard ? 'Simpan Perubahan' : 'Simpan Registrasi'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function RfidDevicesView({
  devices,
  onRefresh,
}: {
  devices: RfidDevice[];
  onRefresh: () => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<RfidDevice | null>(null);
  const [deviceId, setDeviceId] = useState('');
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [mode, setMode] = useState<RfidSource>('USB_HID');
  const [baudRate, setBaudRate] = useState(9600);
  const [deviceStatus, setDeviceStatus] = useState<RfidDevice['status']>('OFFLINE');
  const [active, setActive] = useState(true);

  const openNewDevice = () => {
    setEditingDevice(null);
    setDeviceId('');
    setName('');
    setLocation('');
    setMode('USB_HID');
    setBaudRate(9600);
    setDeviceStatus('OFFLINE');
    setActive(true);
    setModalOpen(true);
  };

  const openEditDevice = (d: RfidDevice) => {
    setEditingDevice(d);
    setDeviceId(d.deviceId);
    setName(d.name);
    setLocation(d.location);
    setMode(d.mode);
    setBaudRate(d.baudRate || 9600);
    setDeviceStatus(d.status);
    setActive(d.active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveRfidDevice({
        deviceId: editingDevice ? editingDevice.deviceId : deviceId.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, ''),
        name: name.trim(),
        location: location.trim(),
        readerType: mode === 'ESP32_GATEWAY' ? 'ESP32 + RC522/PN532' : mode === 'USB_SERIAL' ? 'Serial TTL/USB' : 'USB HID Wedge',
        mode,
        baudRate,
        status: deviceStatus,
        active,
      });
      pushToast('success', editingDevice ? 'Perangkat RFID diperbarui' : 'Perangkat RFID disimpan');
      setModalOpen(false);
      setEditingDevice(null);
      await onRefresh();
    } catch (err) {
      pushToast('error', 'Gagal menyimpan perangkat', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#243B64]">Perangkat Reader RFID</h2>
          <p className="text-xs text-[#646A75] mt-0.5">Kelola titik pembacaan kartu di kantin utama, kantin putra/putri, dan gateway ESP32.</p>
        </div>
        <button type="button" onClick={openNewDevice} className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer">
          <Plus className="w-4 h-4" />
          <span>Tambah Perangkat</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {devices.length === 0 ? (
          <div className="md:col-span-3 bg-white border border-[#EAE2D3] rounded-xl p-10 text-center text-xs text-[#646A75]">
            Belum ada perangkat RFID terdaftar.
          </div>
        ) : (
          devices.map((d) => (
            <div key={d.deviceId} className="bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] text-[#A6864C]">{d.deviceId}</p>
                  <h4 className="text-sm font-semibold text-[#243B64] mt-0.5">{d.name}</h4>
                  <p className="text-xs text-[#646A75]">{d.location}</p>
                </div>
                <StatusText label={d.active ? d.status : 'NONAKTIF'} tone={!d.active ? 'crimson' : d.status === 'ONLINE' || d.status === 'CONNECTED' ? 'navy' : 'muted'} />
              </div>
              <div className="pt-3 border-t border-[#F2F3F5] flex items-center justify-between text-[11px] text-[#646A75]">
                <span>Mode: <strong className="text-[#30343B]">{d.mode}</strong>{d.mode === 'USB_SERIAL' ? ` · ${d.baudRate || 9600} baud` : ''}</span>
                <button
                  type="button"
                  onClick={() => openEditDevice(d)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#243B64] hover:bg-[#F5F0E6] rounded-md cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />Edit
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-2">
        <h3 className="text-sm font-semibold text-[#243B64]">Integrasi Endpoint ESP32 RFID Gateway</h3>
        <p className="text-xs text-[#646A75] leading-relaxed">
          Kirim pembacaan kartu dari ESP32 melalui <span className="font-mono text-[#243B64]">POST /api/rfid/gateway/scan</span> menggunakan HTTPS, <span className="font-mono">deviceId</span>, <span className="font-mono">uid</span>, <span className="font-mono">timestamp</span> (toleransi 120 detik), <span className="font-mono">nonce</span> unik anti-replay, dan HMAC-SHA256 <span className="font-mono">signature</span> menggunakan <span className="font-mono">RFID_GATEWAY_SHARED_SECRET</span> di server. Jangan pernah menyimpan kredensial Firebase Admin di ESP32.
        </p>
      </div>

      <Modal open={modalOpen} title={editingDevice ? 'Edit Perangkat RFID Reader' : 'Tambah Perangkat RFID Reader'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <input
            type="text"
            required
            disabled={Boolean(editingDevice)}
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            placeholder="Device ID (mis: RDR-PUTRA-01)"
            className="w-full px-3 py-2.5 text-sm font-mono border border-[#D9DCE2] rounded-lg disabled:bg-[#F2F3F5] disabled:text-[#646A75]"
          />
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Perangkat (mis: Kasir Kantin Putra)" className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg" />
          <input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Lokasi (mis: Kantin Gedung B)" className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg" />
          <select value={mode} onChange={(e) => setMode(e.target.value as RfidSource)} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
            <option value="USB_HID">USB HID (Keyboard Wedge)</option>
            <option value="USB_SERIAL">USB Serial (Web Serial API)</option>
            <option value="ESP32_GATEWAY">ESP32 Wi-Fi Gateway</option>
          </select>
          {mode === 'USB_SERIAL' && (
            <input type="number" value={baudRate} onChange={(e) => setBaudRate(Number(e.target.value))} placeholder="Baud Rate (9600)" className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg" />
          )}
          {editingDevice && (
            <div className="space-y-3">
              <select value={deviceStatus} onChange={(e) => setDeviceStatus(e.target.value as RfidDevice['status'])} className="w-full px-3 py-2.5 text-sm border border-[#D9DCE2] rounded-lg bg-white">
                <option value="ONLINE">ONLINE</option>
                <option value="OFFLINE">OFFLINE</option>
                <option value="CONNECTED">CONNECTED</option>
                <option value="DISCONNECTED">DISCONNECTED</option>
                <option value="ERROR">ERROR</option>
              </select>
              <label className="flex items-center gap-2 text-xs text-[#30343B] cursor-pointer">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                <span>Perangkat aktif digunakan di POS</span>
              </label>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs text-[#646A75] hover:bg-[#F2F3F5] rounded-lg cursor-pointer">Batal</button>
            <button type="submit" className="px-5 py-2 text-xs font-semibold bg-[#243B64] text-white rounded-lg cursor-pointer">{editingDevice ? 'Simpan Perubahan' : 'Simpan'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function RfidTestView() {
  const { pushToast } = useToast();
  const [mode, setMode] = useState<RfidSource>('USB_HID');
  const [status, setStatus] = useState<'CONNECTED' | 'DISCONNECTED' | 'ERROR'>('DISCONNECTED');
  const [detail, setDetail] = useState('Siap menguji reader...');
  const [logs, setLogs] = useState<string[]>([]);
  const [lastScan, setLastScan] = useState<{ uid: string; deviceId: string; source: string; at: string; cardStatus: string; student: string } | null>(null);
  const [demoUid, setDemoUid] = useState('04A1B2C3D4');
  const serialRef = useRef<RFIDSerialAdapter | null>(null);

  const appendLog = (msg: string) => {
    setLogs((prev) => [`${new Date().toLocaleTimeString('id-ID')}  ${msg}`, ...prev.slice(0, 29)]);
  };

  const inspectUid = async (uid: string, deviceId: string, source: RfidSource) => {
    appendLog(`Memeriksa UID ${uid} (${source})...`);
    try {
      const res = await lookupRfidCard(uid);
      setLastScan({
        uid,
        deviceId,
        source,
        at: new Date().toLocaleTimeString('id-ID'),
        cardStatus: res.card ? res.card.status : 'UNREGISTERED',
        student: res.student ? `${res.student.fullName} (${res.student.className})` : 'Belum terdaftar',
      });
    } catch (err) {
      appendLog(`Error lookup: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  useEffect(() => {
    const callbacks = {
      onScan: (ev: { uid: string; deviceId: string; source: RfidSource }) => {
        void inspectUid(ev.uid, ev.deviceId, ev.source);
      },
      onStatusChange: (s: 'CONNECTED' | 'DISCONNECTED' | 'ERROR', d?: string) => {
        setStatus(s);
        if (d) setDetail(d);
      },
      onLog: appendLog,
    };
    if (mode === 'USB_HID') {
      const hid = new RFIDHIDAdapter('TEST-HID-01', callbacks);
      hid.start();
      return () => hid.stop();
    }
    if (mode === 'ESP32_GATEWAY') {
      const gw = new RFIDGatewayAdapter(null, callbacks);
      gw.connect();
      return () => gw.disconnect();
    }
    setStatus('DISCONNECTED');
    setDetail('Tekan Hubungkan Web Serial untuk memilih port reader.');
    return () => {
      void serialRef.current?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const handleTestGatewayPush = async () => {
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sesi login tidak ditemukan.');
      const res = await fetch('/api/rfid/gateway/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ uid: demoUid, deviceId: 'ESP32-TEST-01' }),
      });
      if (!res.ok) throw new Error('Gagal mengirim uji gateway.');
      pushToast('info', 'Event uji DEMO dikirim ke stream ESP32');
    } catch (err) {
      pushToast('error', 'Uji gateway gagal', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-5 max-w-[1200px] mx-auto">
      <div className="bg-[#F3ECDD] border border-[#C6A66B] rounded-xl p-4 text-xs text-[#30343B] flex items-center gap-3">
        <ShieldAlert className="w-4 h-4 text-[#A6864C] shrink-0" />
        <span>Halaman Pengujian Reader RFID tidak pernah memotong saldo siswa. Mode pengujian manual/DEMO hanya untuk validasi alur perangkat sebelum reader fisik dipasang.</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#243B64] flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-[#C6A66B]" />
              <span>Koneksi Reader</span>
            </h3>
            <StatusText label={status} tone={status === 'CONNECTED' ? 'navy' : status === 'ERROR' ? 'crimson' : 'gold'} />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F3F5] rounded-lg">
            {[
              { id: 'USB_HID' as RfidSource, label: 'USB HID', icon: Usb },
              { id: 'USB_SERIAL' as RfidSource, label: 'Web Serial', icon: Cable },
              { id: 'ESP32_GATEWAY' as RfidSource, label: 'ESP32', icon: Radio },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <button key={m.id} type="button" onClick={() => setMode(m.id)} className={`flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md cursor-pointer ${mode === m.id ? 'bg-white text-[#243B64] shadow-sm' : 'text-[#646A75]'}`}>
                  <Icon className="w-3.5 h-3.5" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#646A75]">{detail}</p>

          {mode === 'USB_SERIAL' && (
            <button
              type="button"
              onClick={async () => {
                const ad = new RFIDSerialAdapter('TEST-SERIAL-01', 9600, {
                  onScan: (ev) => void inspectUid(ev.uid, ev.deviceId, ev.source),
                  onStatusChange: (s, d) => { setStatus(s); if (d) setDetail(d); },
                  onLog: appendLog,
                });
                serialRef.current = ad;
                await ad.connect();
              }}
              className="w-full py-2.5 text-xs font-medium bg-[#243B64] text-white rounded-lg cursor-pointer"
            >
              Hubungkan Web Serial Reader
            </button>
          )}

          <div className="pt-3 border-t border-[#F2F3F5] space-y-2">
            <p className="text-[11px] font-medium text-[#A6864C]">Uji Pipeline (DEMO — bukan transaksi produksi)</p>
            <div className="flex gap-2">
              <input type="text" value={demoUid} onChange={(e) => setDemoUid(e.target.value.toUpperCase())} className="flex-1 px-3 py-2 text-xs font-mono border border-[#D9DCE2] rounded-lg" />
              <button type="button" onClick={() => void inspectUid(normalizeUid(demoUid), 'DEMO-LOCAL', mode)} className="px-3 py-2 text-xs font-medium bg-[#F5F0E6] border border-[#C6A66B] text-[#243B64] rounded-lg cursor-pointer whitespace-nowrap">
                Cek DEMO
              </button>
              {mode === 'ESP32_GATEWAY' && (
                <button type="button" onClick={() => void handleTestGatewayPush()} className="px-3 py-2 text-xs font-medium bg-[#243B64] text-white rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap">
                  <Send className="w-3.5 h-3.5" />
                  Push SSE
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#EAE2D3] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#243B64] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#C6A66B]" />
            <span>Hasil Identifikasi Terakhir</span>
          </h3>
          {lastScan ? (
            <div className="p-4 rounded-lg bg-[#F5F0E6] border border-[#EAE2D3] grid grid-cols-2 gap-3 text-xs">
              <div><p className="text-[#646A75]">UID Terakhir</p><p className="font-mono font-semibold text-[#243B64] mt-0.5">{lastScan.uid}</p></div>
              <div><p className="text-[#646A75]">Status Kartu</p><p className="font-semibold text-[#243B64] mt-0.5">{lastScan.cardStatus}</p></div>
              <div><p className="text-[#646A75]">Siswa</p><p className="font-medium text-[#30343B] mt-0.5">{lastScan.student}</p></div>
              <div><p className="text-[#646A75]">Perangkat / Sumber</p><p className="text-[#30343B] mt-0.5">{lastScan.deviceId} · {lastScan.source}</p></div>
              <div className="col-span-2"><p className="text-[#646A75]">Waktu</p><p className="font-mono text-[#30343B] mt-0.5">{lastScan.at}</p></div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-[#646A75] border border-dashed border-[#D9DCE2] rounded-lg">
              Tempelkan kartu RFID fisik pada reader untuk melihat hasil pembacaan.
            </div>
          )}

          <div>
            <p className="text-[11px] font-medium text-[#646A75] mb-1.5">Log Perangkat</p>
            <div className="bg-[#1B2D4D] text-[#F5F0E6] font-mono text-[11px] rounded-lg p-3 h-40 overflow-y-auto space-y-1">
              {logs.length === 0 ? <p className="text-[#F5F0E6]/50">Menunggu aktivitas scan...</p> : logs.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

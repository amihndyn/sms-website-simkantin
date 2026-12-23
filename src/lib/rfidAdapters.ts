import type { RFIDScanEvent, RfidSource } from '../types/simkantin';
import { normalizeUid } from './format';

export interface RfidAdapterCallbacks {
  onScan: (event: RFIDScanEvent) => void;
  onStatusChange?: (status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR', detail?: string) => void;
  onLog?: (message: string) => void;
}

// Cooldown prevents accidental double scans of the same card UID
export class ScanDeduplicator {
  private lastUid = '';
  private lastAt = 0;

  constructor(private cooldownMs = 2500) {}

  shouldAccept(uid: string): boolean {
    const now = Date.now();
    if (uid === this.lastUid && now - this.lastAt < this.cooldownMs) {
      return false;
    }
    this.lastUid = uid;
    this.lastAt = now;
    return true;
  }

  reset(): void {
    this.lastUid = '';
    this.lastAt = 0;
  }
}

/**
 * 1. USB HID RFID Reader Adapter (Keyboard wedge sending UID + Enter)
 */
export class RFIDHIDAdapter {
  private buffer = '';
  private lastKeyTime = 0;
  private listener: ((e: KeyboardEvent) => void) | null = null;
  private dedup = new ScanDeduplicator(2500);

  constructor(private deviceId: string, private callbacks: RfidAdapterCallbacks) {}

  start(): void {
    if (this.listener) return;
    this.listener = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      // Allow scan only if not typing inside a regular form field (unless marked data-rfid-capture)
      if (isEditable && !target.hasAttribute('data-rfid-capture')) {
        return;
      }

      const now = Date.now();
      if (now - this.lastKeyTime > 120) {
        this.buffer = '';
      }
      this.lastKeyTime = now;

      if (e.key === 'Enter') {
        const uid = normalizeUid(this.buffer);
        this.buffer = '';
        if (uid.length >= 4 && uid.length <= 32 && /^[A-Z0-9]+$/.test(uid)) {
          if (this.dedup.shouldAccept(uid)) {
            this.callbacks.onLog?.(`[HID] Kartu terbaca: ${uid}`);
            this.callbacks.onScan({
              uid,
              deviceId: this.deviceId,
              timestamp: now,
              source: 'USB_HID',
            });
          } else {
            this.callbacks.onLog?.(`[HID] Double-scan diabaikan: ${uid}`);
          }
        }
        return;
      }

      if (e.key.length === 1 && /[a-fA-F0-9]/.test(e.key)) {
        this.buffer += e.key;
      }
    };
    window.addEventListener('keydown', this.listener);
    this.callbacks.onStatusChange?.('CONNECTED', 'USB HID aktif mendengarkan reader keyboard.');
  }

  stop(): void {
    if (this.listener) {
      window.removeEventListener('keydown', this.listener);
      this.listener = null;
    }
    this.callbacks.onStatusChange?.('DISCONNECTED', 'USB HID dihentikan.');
  }
}

/**
 * 2. USB Serial RFID Reader Adapter (Web Serial API)
 */
interface SerialPortLike {
  open(opts: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}

interface NavigatorSerialLike {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
}

export class RFIDSerialAdapter {
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private running = false;
  private dedup = new ScanDeduplicator(2500);

  constructor(
    private deviceId: string,
    private baudRate: number,
    private callbacks: RfidAdapterCallbacks
  ) {}

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  async connect(): Promise<boolean> {
    if (!RFIDSerialAdapter.isSupported()) {
      this.callbacks.onStatusChange?.(
        'ERROR',
        'Browser ini tidak mendukung Web Serial API. Gunakan Chrome/Edge melalui HTTPS, USB HID, atau ESP32 Gateway.'
      );
      return false;
    }
    try {
      const nav = navigator as unknown as NavigatorSerialLike;
      const port = await nav.serial!.requestPort();
      await port.open({ baudRate: this.baudRate });
      this.port = port;
      this.running = true;
      this.callbacks.onStatusChange?.('CONNECTED', `Terhubung via Web Serial (${this.baudRate} baud).`);
      this.callbacks.onLog?.(`[SERIAL] Port dibuka pada ${this.baudRate} baud.`);
      void this.readLoop();
      return true;
    } catch (err) {
      this.callbacks.onStatusChange?.(
        'DISCONNECTED',
        err instanceof Error ? err.message : 'Gagal membuka port serial.'
      );
      return false;
    }
  }

  private async readLoop(): Promise<void> {
    if (!this.port?.readable) return;
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      this.reader = this.port.readable.getReader();
      while (this.running) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            const uid = normalizeUid(line);
            if (uid.length >= 4 && uid.length <= 32 && /^[A-Z0-9]+$/.test(uid)) {
              if (this.dedup.shouldAccept(uid)) {
                this.callbacks.onLog?.(`[SERIAL] Kartu terbaca: ${uid}`);
                this.callbacks.onScan({
                  uid,
                  deviceId: this.deviceId,
                  timestamp: Date.now(),
                  source: 'USB_SERIAL',
                });
              }
            }
          }
        }
      }
    } catch (err) {
      if (this.running) {
        this.callbacks.onStatusChange?.(
          'ERROR',
          err instanceof Error ? `Koneksi serial terputus: ${err.message}` : 'Koneksi serial terputus.'
        );
      }
    } finally {
      this.running = false;
      this.reader = null;
    }
  }

  async disconnect(): Promise<void> {
    this.running = false;
    try {
      if (this.reader) {
        await this.reader.cancel();
      }
      if (this.port) {
        await this.port.close();
      }
    } catch {
      // ignore close errors
    } finally {
      this.port = null;
      this.callbacks.onStatusChange?.('DISCONNECTED', 'Port serial ditutup.');
    }
  }
}

/**
 * 3. ESP32 RFID Gateway Adapter (Server-Sent Events real-time stream)
 */
export class RFIDGatewayAdapter {
  private source: EventSource | null = null;
  private dedup = new ScanDeduplicator(2500);

  constructor(private deviceFilterId: string | null, private callbacks: RfidAdapterCallbacks) {}

  connect(): void {
    if (this.source) return;
    try {
      const es = new EventSource('/api/rfid/gateway/events');
      es.onopen = () => {
        this.callbacks.onStatusChange?.('CONNECTED', 'Terhubung ke ESP32 RFID Gateway stream.');
        this.callbacks.onLog?.('[ESP32] Stream SSE aktif.');
      };
      es.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data) as Partial<RFIDScanEvent> & { type?: string };
          if (payload.type === 'CONNECTED' || !payload.uid) return;
          if (this.deviceFilterId && payload.deviceId && payload.deviceId !== this.deviceFilterId) return;
          const uid = normalizeUid(payload.uid);
          if (uid.length >= 4 && this.dedup.shouldAccept(uid)) {
            this.callbacks.onLog?.(`[ESP32] Kartu diterima dari ${payload.deviceId}: ${uid}`);
            this.callbacks.onScan({
              uid,
              deviceId: payload.deviceId || 'ESP32-GATEWAY',
              timestamp: payload.timestamp || Date.now(),
              source: 'ESP32_GATEWAY',
            });
          }
        } catch {
          // ignore malformed event
        }
      };
      es.onerror = () => {
        this.callbacks.onStatusChange?.('DISCONNECTED', 'Menghubungkan ulang ke gateway ESP32...');
      };
      this.source = es;
    } catch {
      this.callbacks.onStatusChange?.('ERROR', 'Gagal membuka stream gateway ESP32.');
    }
  }

  disconnect(): void {
    if (this.source) {
      this.source.close();
      this.source = null;
    }
    this.callbacks.onStatusChange?.('DISCONNECTED', 'ESP32 Gateway diputus.');
  }
}

export function createManualDemoScanEvent(uid: string, source: RfidSource = 'USB_HID', deviceId = 'DEMO-READER'): RFIDScanEvent {
  return {
    uid: normalizeUid(uid),
    deviceId,
    timestamp: Date.now(),
    source,
  };
}

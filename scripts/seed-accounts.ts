/**
 * SIMKANTIN Development Account Seeding Script
 * Jalankan hanya pada environment development dengan kredensial service account sendiri:
 *   NODE_ENV=development npx tsx scripts/seed-accounts.ts
 *
 * Jangan menyimpan kredensial atau password di source code produksi.
 */
import crypto from 'crypto';
import dotenv from 'dotenv';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

dotenv.config();

if (process.env.NODE_ENV === 'production') {
  console.error('DITOLAK: Script seed akun demo tidak boleh dijalankan di environment production.');
  process.exit(1);
}

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

if (!projectId || !clientEmail || !privateKey) {
  console.error('Harap isi FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, dan FIREBASE_PRIVATE_KEY pada .env');
  process.exit(1);
}

const app = getApps().length
  ? getApps()[0]
  : initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) });

const auth = getAuth(app);
const db = getFirestore(app);

const DEMO_ACCOUNTS = [
  { email: 'superadmin@simkantin-demo.example.com', displayName: 'H. Ahmad Fauzi (Super Admin)', role: 'SUPER_ADMIN' },
  { email: 'adminkantin@simkantin-demo.example.com', displayName: 'Siti Aminah (Admin Kantin)', role: 'ADMIN_KANTIN' },
  { email: 'kasir@simkantin-demo.example.com', displayName: 'Budi Santoso (Kasir Utama)', role: 'KASIR' },
  { email: 'gudang@simkantin-demo.example.com', displayName: 'Rizky Pratama (Petugas Gudang)', role: 'GUDANG' },
  { email: 'bendahara@simkantin-demo.example.com', displayName: 'Dra. Nurul Hidayah (Bendahara)', role: 'BENDAHARA' },
  { email: 'siswa@simkantin-demo.example.com', displayName: 'Muhammad Alif (Kelas 5A)', role: 'SISWA', studentId: 'STU-2026-001' },
  { email: 'orangtua@simkantin-demo.example.com', displayName: 'Bapak Hendra Wijaya (Wali Murid)', role: 'ORANG_TUA', linkedStudentIds: ['STU-2026-001'] },
] as const;

async function main() {
  console.log('\n=== SIMKANTIN — Seed Akun Demo Development ===\n');
  for (const acc of DEMO_ACCOUNTS) {
    const tempPassword = crypto.randomBytes(9).toString('base64url') + '!9A';
    let user;
    try {
      user = await auth.getUserByEmail(acc.email);
      console.log(`[SKIP] Akun sudah ada: ${acc.email} (UID: ${user.uid})`);
    } catch {
      user = await auth.createUser({
        email: acc.email,
        password: tempPassword,
        displayName: acc.displayName,
        emailVerified: true,
      });
      console.log(`[NEW]  ${acc.role.padEnd(13)} | ${acc.email} | TempPass: ${tempPassword}`);
    }

    await auth.setCustomUserClaims(user.uid, { role: acc.role });
    await db.collection('users').doc(user.uid).set(
      {
        uid: user.uid,
        email: acc.email,
        displayName: acc.displayName,
        role: acc.role,
        status: 'ACTIVE',
        mustChangePassword: true,
        ...('studentId' in acc ? { studentId: acc.studentId } : {}),
        ...('linkedStudentIds' in acc ? { linkedStudentIds: acc.linkedStudentIds } : {}),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }
  console.log('\nSelesai. Simpan password sementara hanya untuk pengujian lokal development.\n');
}

main().catch((err) => {
  console.error('Gagal menjalankan seed:', err);
  process.exit(1);
});

import { FieldValue } from 'firebase-admin/firestore';
import type { UserRole } from '../shared/types';
import { getAdminAuth, getAdminDb } from '../api/_lib/admin';
import { writeAuditLog } from '../api/_lib/audit';
import { generateTempPassword } from '../api/_lib/passwords';

interface SeedAccountSpec {
  role: Extract<UserRole, 'admin' | 'superadmin'>;
  displayName: string;
  localPart: string;
}

const ACCOUNTS: readonly SeedAccountSpec[] = [
  { role: 'admin', displayName: 'School Administrator', localPart: 'admin' },
  { role: 'superadmin', displayName: 'School Owner (Recovery)', localPart: 'superadmin' },
];

async function ensureAdminAccount(
  spec: SeedAccountSpec,
  domain: string,
): Promise<{ email: string; created: boolean; temporaryPassword?: string; uid: string }> {
  const auth = getAdminAuth();
  const db = getAdminDb();
  const loginEmail = `${spec.localPart}@${domain}`;

  try {
    const existing = await auth.getUserByEmail(loginEmail);
    const existingMustChange = existing.customClaims?.mustChange === true;

    await auth.setCustomUserClaims(existing.uid, {
      role: spec.role,
      entityId: null,
      mustChange: existingMustChange,
    });

    await db.collection('users').doc(existing.uid).set(
      {
        role: spec.role,
        entityId: null,
        displayName: spec.displayName,
        loginEmail,
        active: !existing.disabled,
        mustChange: existingMustChange,
      },
      { merge: true },
    );

    return { email: loginEmail, created: false, uid: existing.uid };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code !== 'auth/user-not-found') {
      throw err;
    }
  }

  const temporaryPassword = generateTempPassword();
  const created = await auth.createUser({
    email: loginEmail,
    password: temporaryPassword,
    displayName: spec.displayName,
    disabled: false,
  });

  await auth.setCustomUserClaims(created.uid, {
    role: spec.role,
    entityId: null,
    mustChange: true,
  });

  await db.collection('users').doc(created.uid).set({
    role: spec.role,
    entityId: null,
    displayName: spec.displayName,
    loginEmail,
    active: true,
    mustChange: true,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: 'seed-script',
  });

  await writeAuditLog({
    actorUid: 'seed-script',
    actorRole: 'superadmin',
    action: 'user.seed_admin',
    entityType: 'user',
    entityId: created.uid,
    summary: `Seeded ${spec.role} account (${loginEmail})`,
  });

  return { email: loginEmail, created: true, temporaryPassword, uid: created.uid };
}

async function main(): Promise<void> {
  const domain = (process.env.LOGIN_EMAIL_DOMAIN || 'cambridge-school.com').trim().toLowerCase();

  console.log(`Seeding admin accounts for domain: ${domain}`);
  for (const spec of ACCOUNTS) {
    const result = await ensureAdminAccount(spec, domain);
    if (result.created) {
      console.log(
        `[CREATED] ${spec.role}: email=${result.email} uid=${result.uid} temporaryPassword=${result.temporaryPassword}`,
      );
    } else {
      console.log(
        `[EXISTS]  ${spec.role}: email=${result.email} uid=${result.uid} (claims synced)`,
      );
    }
  }
}

main().catch((err) => {
  console.error('Seed failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});

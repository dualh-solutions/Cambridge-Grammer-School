import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';

const PROJECT_ID = 'demo-cambridge-test';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

// --- Helper builders ---------------------------------------------------------

function unauthenticatedFs() {
  return env.unauthenticatedContext().firestore();
}

function studentFs(uid: string, entityId: string, mustChange = false) {
  return env.authenticatedContext(uid, { role: 'student', entityId, mustChange }).firestore();
}

function teacherFs(uid: string, entityId: string) {
  return env
    .authenticatedContext(uid, { role: 'teacher', entityId, mustChange: false })
    .firestore();
}

function adminFs(uid: string) {
  return env
    .authenticatedContext(uid, { role: 'admin', entityId: null, mustChange: false })
    .firestore();
}

// --- Tests -------------------------------------------------------------------

describe('Firestore Security Rules – Phase 1', () => {
  describe('Unauthenticated', () => {
    it('cannot read any users document', async () => {
      const db = unauthenticatedFs();
      await assertFails(db.collection('users').doc('uid-admin').get());
    });

    it('cannot read settings', async () => {
      const db = unauthenticatedFs();
      await assertFails(db.collection('settings').doc('school').get());
    });

    it('cannot read setup collections', async () => {
      const db = unauthenticatedFs();
      await assertFails(db.collection('sessions').doc('2026-27').get());
    });
  });

  describe('users collection', () => {
    beforeAll(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await ctx
          .firestore()
          .collection('users')
          .doc('uid-admin')
          .set({ role: 'admin', mustChange: false });
        await ctx
          .firestore()
          .collection('users')
          .doc('uid-student-a')
          .set({ role: 'student', mustChange: false });
      });
    });

    it('signed-in user can read own users document (even with mustChange=true)', async () => {
      const db = studentFs('uid-student-a', 'p-01', true);
      await assertSucceeds(db.collection('users').doc('uid-student-a').get());
    });

    it("student cannot read another student's users document", async () => {
      const db = studentFs('uid-student-b', 'p-02');
      await assertFails(db.collection('users').doc('uid-student-a').get());
    });

    it('admin can read any users document', async () => {
      const db = adminFs('uid-admin');
      await assertSucceeds(db.collection('users').doc('uid-student-a').get());
    });

    it('no client can write to users collection', async () => {
      const db = adminFs('uid-admin');
      await assertFails(db.collection('users').doc('uid-admin').set({ role: 'superadmin' }));
    });
  });

  describe('settings collection', () => {
    it('admin can read settings/school', async () => {
      const db = adminFs('uid-admin');
      await assertSucceeds(db.collection('settings').doc('school').get());
    });

    it('active student can read settings/school (not counters)', async () => {
      const db = studentFs('uid-student-a', 'p-01');
      await assertSucceeds(db.collection('settings').doc('school').get());
    });

    it('no client can read settings/counters', async () => {
      const db = studentFs('uid-student-a', 'p-01');
      await assertFails(db.collection('settings').doc('counters').get());
    });

    it('admin cannot write settings/counters', async () => {
      const db = adminFs('uid-admin');
      await assertFails(db.collection('settings').doc('counters').set({ receipt: 999 }));
    });

    it('admin can write settings/school', async () => {
      const db = adminFs('uid-admin');
      await assertSucceeds(db.collection('settings').doc('school').set({ name: 'Cambridge' }));
    });

    it('teacher cannot write settings', async () => {
      const db = teacherFs('uid-teacher', 't-001');
      await assertFails(db.collection('settings').doc('school').set({ name: 'Hacked' }));
    });

    it('user with mustChange=true cannot read settings', async () => {
      const db = studentFs('uid-student-a', 'p-01', true);
      await assertFails(db.collection('settings').doc('school').get());
    });
  });

  describe('setup collections (sessions, classes, etc.)', () => {
    it('active teacher can read sessions', async () => {
      const db = teacherFs('uid-teacher', 't-001');
      await assertSucceeds(db.collection('sessions').doc('2026-27').get());
    });

    it('teacher cannot write to sessions', async () => {
      const db = teacherFs('uid-teacher', 't-001');
      await assertFails(db.collection('sessions').doc('2026-27').set({ name: '2026-27' }));
    });

    it('admin can write to sessions', async () => {
      const db = adminFs('uid-admin');
      await assertSucceeds(db.collection('sessions').doc('2026-27').set({ name: '2026-27' }));
    });
  });

  describe('auditLogs collection', () => {
    it('admin can read auditLogs', async () => {
      const db = adminFs('uid-admin');
      await assertSucceeds(db.collection('auditLogs').get());
    });

    it('student cannot read auditLogs', async () => {
      const db = studentFs('uid-student-a', 'p-01');
      await assertFails(db.collection('auditLogs').get());
    });

    it('admin cannot write auditLogs (server-only)', async () => {
      const db = adminFs('uid-admin');
      await assertFails(
        db.collection('auditLogs').add({ action: 'test', summary: 'Direct write blocked' }),
      );
    });
  });

  describe('Default deny for unspecified collections', () => {
    it('no one can read or write invoices directly', async () => {
      const db = adminFs('uid-admin');
      await assertFails(db.collection('invoices').doc('some-id').get());
    });

    it('student cannot read students collection directly (Phase 1 – not yet configured)', async () => {
      const db = studentFs('uid-student-a', 'p-01');
      await assertFails(db.collection('students').doc('p-01').get());
    });
  });
});

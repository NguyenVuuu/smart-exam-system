import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

test('IP enum migration preserves existing rows and allows new warning values after commit', async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TYPE "ViolationType" AS ENUM ('TAB_SWITCH');
      CREATE TABLE fixture (id integer PRIMARY KEY, type "ViolationType");
      INSERT INTO fixture VALUES (1, 'TAB_SWITCH');`)
    const migration = await readFile(resolve('prisma/migrations/20261209030000_exam_ip_warnings/migration.sql'), 'utf8')
    await db.exec(migration)
    await db.exec(`INSERT INTO fixture VALUES (2, 'IP_CHANGED'), (3, 'SHARED_IP');`)
    assert.deepEqual((await db.query('SELECT type::text FROM fixture ORDER BY id')).rows,
      [{ type: 'TAB_SWITCH' }, { type: 'IP_CHANGED' }, { type: 'SHARED_IP' }])
  } finally { await db.close() }
})

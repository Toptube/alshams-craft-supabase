#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const androidDir = resolve(rootDir, 'android');

function run(cmd) {
  console.log(`\n[android:sync] > ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: rootDir });
}

if (!existsSync(androidDir)) {
  console.log('[android:sync] مشروع android غير موجود — جاري التهيئة عبر npx cap add android ...');
  run('npx cap add android');
}

run('npx cap sync android');
run('node scripts/prepare-android-apk.mjs');
console.log('\n[android:sync] ✅ تمت تهيئة ومزامنة مشروع الأندرويد بنجاح.');

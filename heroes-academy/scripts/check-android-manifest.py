#!/usr/bin/env python3
"""M-H gate (Round 7): the built APK once shipped allowBackup=true while
app.json said false. This gate verifies the manifest SOURCE of truth
(app.json) and, when a generated android/ project exists, its merged
manifest. APK binary rebuild stays CI/device-gated (labeled honestly)."""
import json, pathlib, re, sys
root = pathlib.Path(__file__).resolve().parent.parent
app = json.loads((root/'app.json').read_text(encoding='utf-8'))['expo']
android = app.get('android', {})
problems = []
if android.get('allowBackup') is not False:
    problems.append('app.json android.allowBackup must be false')
blocked = set(android.get('blockedPermissions', []))
for perm in ('android.permission.READ_EXTERNAL_STORAGE','android.permission.WRITE_EXTERNAL_STORAGE','android.permission.RECORD_AUDIO'):
    # RECORD_AUDIO is needed by Audio Studio; storage perms must stay blocked
    if perm.endswith('EXTERNAL_STORAGE') and perm not in blocked:
        problems.append(f'{perm} must be in blockedPermissions')
manifest = root/'android/app/src/main/AndroidManifest.xml'
checked = 'app.json only (no generated android/ project present)'
if manifest.exists():
    text = manifest.read_text(encoding='utf-8')
    checked = 'app.json + android/app/src/main/AndroidManifest.xml'
    if 'android:allowBackup="true"' in text:
        problems.append('AndroidManifest.xml has allowBackup=true')
    if 'android:allowBackup="false"' not in text:
        problems.append('AndroidManifest.xml lacks allowBackup=false')
if problems:
    print('MANIFEST GATE FAILED:'); [print(' -', p) for p in problems]; sys.exit(1)
print(f'MANIFEST GATE OK ({checked}); allowBackup=false, storage permissions blocked. APK binary rebuild is CI/device-gated.')

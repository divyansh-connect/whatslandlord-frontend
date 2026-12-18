"""Offline gate for the full communications-staging APK. Reads public data only."""
import argparse
import re
import subprocess
import zipfile
from pathlib import Path

PACKAGE = 'com.essencedivine.whatslandlord.staging'
TEAM = b'https://property.whatslandlord.com/communications-staging/team/'
BUNDLE = 'assets/index.android.bundle'


def verify(badging, certs, bundle, api, fingerprint):
    package = re.search(r"^package: name='([^']+)'", badging, re.M)
    if not package or package[1] != PACKAGE or 'application-debuggable' in badging:
        raise ValueError('Expected the full non-debuggable staging Android package')
    for permission in ('RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS'):
        if f"name='android.permission.{permission}'" not in badging:
            raise ValueError('Missing Android audio permission')
    expected = fingerprint.replace(':', '').lower()
    signers = re.findall(r'^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]+)$', certs, re.M)
    if (not re.fullmatch('[a-f0-9]{64}', expected) or len(signers) != 1 or
            signers[0].lower() != expected or 'android debug' in certs.lower()):
        raise ValueError('Signer must match the independently approved staging-only certificate')
    if (not re.fullmatch(r'https://[a-z0-9.-]+/api/v1', api) or
            not re.search(r'(?:/|[.-])staging[.-]', api) or 'production' in api or
            re.search(r'\.(?:invalid|test|example|localhost|example\.(?:org|com|net))/', api)):
        raise ValueError('Require the approved staging API, never a fixture')
    if TEAM not in bundle or api.encode() not in bundle:
        raise ValueError('Missing pinned team page or approved staging API in the Android bundle')
    if re.search(rb'(?:whatslandlord|whatsland|doorloop)-backend-production', bundle, re.I):
        raise ValueError('Android bundle contains a production host')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    parser.add_argument('--api', required=True)
    parser.add_argument('--staging-cert-sha256', required=True)
    args = parser.parse_args()
    apk = args.apk.resolve(strict=True)
    certs = subprocess.check_output(['apksigner', 'verify', '--print-certs', apk], text=True)
    badging = subprocess.check_output(['aapt', 'dump', 'badging', apk], text=True)
    with zipfile.ZipFile(apk) as archive:
        if archive.namelist().count(BUNDLE) != 1:
            raise ValueError('Expected one embedded Android bundle')
        verify(badging, certs, archive.read(BUNDLE), args.api, args.staging_cert_sha256)
    print('PASS full staging package, signer, audio permissions and bundled endpoints')


if __name__ == '__main__':
    main()

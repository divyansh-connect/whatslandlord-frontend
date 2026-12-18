"""No signing material, network access or Android installation required."""
import unittest
from scripts.verify_staging_apk import verify, PACKAGE, TEAM

CERT = '0a' * 32
API = 'https://api-staging.fixture.local/api/v1'
GOOD = {
    'badging': f"package: name='{PACKAGE}'\nuses-permission: name='android.permission.RECORD_AUDIO'\n"
               "uses-permission: name='android.permission.MODIFY_AUDIO_SETTINGS'\n",
    'certs': f"Signer #1 certificate DN: CN=Fixture\nSigner #1 certificate SHA-256 digest: {CERT}\n",
    'bundle': TEAM + b'\0' + API.encode(),
    'api': API,
    'fingerprint': CERT,
}


class StagingArtifact(unittest.TestCase):
    def test_staging(self):
        verify(**GOOD)

    def test_misconfigured_packages_and_bundles(self):
        for change in [
            {'badging': GOOD['badging'].replace('.staging', suffix)} for suffix in ['', '.commstage']
        ] + [
            {'badging': GOOD['badging'] + 'application-debuggable'},
            {'badging': GOOD['badging'].replace('MODIFY_AUDIO_SETTINGS', '')},
            {'certs': GOOD['certs'].replace('Fixture', 'Android Debug')},
            {'fingerprint': 'ff'*32}, {'fingerprint': ''}, {'certs': GOOD['certs']*2},
            {'bundle': TEAM}, {'bundle': API.encode()}, {'api': 'https://api-staging.example.org/api/v1'},
        ] + [
            {'bundle': GOOD['bundle'] + host + b'-backend-production.up.railway.app'}
            for host in (b'whatslandlord', b'whatsland', b'doorloop')
        ]:
            with self.subTest(fields=list(change)):
                with self.assertRaises(ValueError):
                    verify(**{**GOOD, **change})

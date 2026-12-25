import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient
from server import app
import apple


class AppleTest(unittest.TestCase):
    def setUp(self):
        self.root=Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.dict(os.environ,DATA_DIR=str(self.root),APPLE_ORIGIN='',PUBLIC_ORIGIN='http://testserver'))
        self.client=self.enterContext(TestClient(app))
        self.headers={'origin':'http://testserver'}

    def test_default_denied(self):
        self.assertFalse(self.client.get('/apple/status').json()['configured'])
        self.assertEqual(self.client.post('/apple/token',json={},headers=self.headers).status_code,503)

    def test_public_preview(self):
        with patch('apple.itunes',return_value=[]) as search:
            self.assertEqual(self.client.post('/apple/preview',json={'term':'X','country':'us'}).json(),{'items':[]})
            self.assertEqual(self.client.post('/apple/preview',json={'term':'X','country':'fake'}).status_code,400)
            search.assert_called_once()

    def test_ephemeral_signature(self):
        try:
            import jwt
            from cryptography.hazmat.primitives import serialization
            from cryptography.hazmat.primitives.asymmetric import ec
        except ImportError:
            self.skipTest('Optional Apple dependencies')
        key=ec.generate_private_key(ec.SECP256R1())
        path=self.root/'dummy.p8'
        path.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
        with patch.dict(os.environ,APPLE_KEY_PATH=str(path),APPLE_TEAM_ID='ABCDEFGHIJ',APPLE_KEY_ID='KLMNOPQRST',APPLE_ORIGIN='http://localhost:8765'):
            token=apple.mint('http://localhost:8765')
            claims=jwt.decode(token,key.public_key(),algorithms=['ES256'])
            self.assertEqual(claims['origin'],['http://localhost:8765'])
            self.assertEqual(claims['exp']-claims['iat'],1800)
            with self.assertRaises(ValueError):
                apple.mint('https://other.example')

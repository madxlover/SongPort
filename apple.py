"""Optional MusicKit developer credentials stay on the SongPort host."""
import os
import re
import time
from pathlib import Path
from urllib.parse import urlsplit, urlencode
from urllib.request import urlopen
import json


def configured(origin):
    allowed = os.getenv('APPLE_ORIGIN','')
    u = urlsplit(allowed)
    return bool(allowed and allowed == origin and
                (u.scheme == 'https' or (u.scheme == 'http' and u.hostname in ('localhost','127.0.0.1'))) and
                not u.path and not u.query and not u.fragment and u.hostname and
                all(re.fullmatch('[A-Z0-9]{10}', os.getenv(k,'')) for k in ('APPLE_TEAM_ID','APPLE_KEY_ID')) and
                Path(os.getenv('APPLE_KEY_PATH','')).is_file())


def mint(origin):
    if not configured(origin):
        raise ValueError('MusicKit is not configured')
    import jwt
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    key = serialization.load_pem_private_key(Path(os.environ['APPLE_KEY_PATH']).read_bytes(), password=None)
    if not isinstance(key,ec.EllipticCurvePrivateKey) or not isinstance(key.curve,ec.SECP256R1):
        raise ValueError('Expected P-256')
    now=int(time.time())
    return jwt.encode(dict(iss=os.environ['APPLE_TEAM_ID'],iat=now,exp=now+1800,origin=[origin]),
                      key,algorithm='ES256',headers={'kid':os.environ['APPLE_KEY_ID']})


def itunes(term,country):
    params=urlencode(dict(term=term,media='music',entity='song',limit=10,country=country))
    with urlopen('https://itunes.apple.com/search?'+params,timeout=10) as response:
        items=json.load(response)['results']
    return [dict(title=r['trackName'],artist=r['artistName'],album=r.get('collectionName',''),
                 seconds=(r.get('trackTimeMillis') or 0)/1000,region=r.get('country',''))
            for r in items[:10] if r.get('trackName') and r.get('artistName')]

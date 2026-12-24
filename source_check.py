"""Public HTML metadata only. No login, playback or private interfaces."""
import re, sys, html, json
from urllib.request import urlopen

def inspect(source):
    total = re.search(r'id="playlist-track-count">\s*(\d+)', source)
    listing = re.search(r'id="song-list-pre-cache"[^>]*>.*?<ul[^>]*>(.*?)</ul>',source,re.S)
    if not total or not listing:
        raise ValueError("Unknown page; stop")
    ids = re.findall(r'href="/song\?id=(\d+)"', listing[1])
    count = int(total[1])
    return dict(expected=count, visible=len(ids), unique=len(set(ids)),
                status="partial-stop" if len(ids)!=count else "count-only-review")

if __name__=="__main__":
    playlist=sys.argv[1]
    if not re.fullmatch('[0-9]{1,20}',playlist): sys.exit("Numeric playlist ID required")
    with urlopen('https://music.163.com/playlist?id='+playlist,timeout=12) as response:
        print(json.dumps(inspect(response.read().decode())))

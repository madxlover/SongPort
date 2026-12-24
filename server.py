import io, json, sys, threading, argparse
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import playlist

ROOT = Path(__file__).resolve().parent
sys.path.append(str(ROOT/'private/tools'))
slots = threading.BoundedSemaphore(3)
assets = {'/':'index.html','/app.js':'app.js','/style.css':'style.css','/sea.svg':'sea.svg'}

def excel(rows):
    from openpyxl import Workbook
    from openpyxl.cell import WriteOnlyCell
    if not isinstance(rows,list) or len(rows)>30000:
        raise ValueError()
    wb=Workbook(write_only=True)
    sheet=wb.create_sheet('SongPort')
    sheet.freeze_panes='B2'
    for k,width in zip('ABCDEF',[10,44,36,44,14,24]):
        sheet.column_dimensions[k].width=width
    for row in rows:
        if not isinstance(row,list) or len(row)!=6: raise ValueError()
        cells=[]
        for value in row:
            cell=WriteOnlyCell(sheet,value=str(value))
            cell.data_type='s'
            cells.append(cell)
        sheet.append(cells)
    buf=io.BytesIO()
    wb.save(buf)
    return buf.getvalue()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass

    def send(self,body,kind='application/json',status=200):
        if not isinstance(body,bytes):
            body=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name=assets.get(self.path.partition('?')[0])
        if not name: return self.send({},status=404)
        kind={'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8','svg':'image/svg+xml'}[name.split('.')[-1]]
        self.send((ROOT/'web'/name).read_bytes(),kind)

    def do_POST(self):
        if self.headers.get('Origin') not in (None,'http://'+self.headers.get('Host','')) or self.headers.get_content_type()!='application/json':
            return self.send({},status=403)
        if not slots.acquire(False): return self.send({'error':'已有多个任务运行，请稍后重试。'},status=429)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=(8192 if self.path=='/resolve' else 12000000): raise ValueError()
            data=json.loads(self.rfile.read(size))
            if self.path=='/excel':
                return self.send(excel(data),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
            if self.path!='/resolve': return self.send({},status=404)
            link=data['url']
            try: playlist.source(link)
            except ValueError:
                return self.send({'error':'暂不支持此链接。请用公开歌单的完整网址，短链接请先在浏览器打开。'},status=400)
            result=playlist.resolve(link)
            if not result['tracks']: raise ValueError()
            self.send(result)
        except (BrokenPipeError,ConnectionResetError): pass
        except Exception:
            self.send({'error':'未能完成处理，请检查歌单是否公开、链接是否正确，或稍后重试。'},status=422)
        finally:
            slots.release()

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--host',default='127.0.0.1')
    cli.add_argument('--port',type=int,default=8765)
    args=cli.parse_args()
    ThreadingHTTPServer((args.host,args.port),Handler).serve_forever()

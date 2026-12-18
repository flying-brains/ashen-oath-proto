# 스프라이트 생성 도구용 로컬 서버: 프로젝트 폴더를 보여 주고, assets/와 tools/build/ 아래로만 파일 저장을 받음
import http.server, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')   # 고친 파일이 바로 보이게
        super().end_headers()

    def do_POST(self):
        rel = self.path[len('/save/'):] if self.path.startswith('/save/') else ''
        if not (rel.startswith('assets/') or rel.startswith('tools/build/')) or '..' in rel or '\\' in rel:
            self.send_error(400); return
        data = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        path = os.path.join(ROOT, *rel.split('/'))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(data)
        self.send_response(200); self.end_headers(); self.wfile.write(b'ok')

http.server.ThreadingHTTPServer(('127.0.0.1', 8816), Handler).serve_forever()

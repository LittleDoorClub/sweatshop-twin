"""Container-only profile and readiness routes. The public Worker never proxies these paths."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
from pathlib import Path, PurePosixPath
from socket import create_connection
import subprocess
import tarfile
import tempfile
import threading

HOME = Path.home()
PROFILE = ('.config/OrcaSlicer', '.local/share/keyrings')
MAX_PROFILE_BYTES = 32 * 1024 * 1024
LOCK = threading.Lock()
desktop = None


def restore(archive):
    with tarfile.open(fileobj=archive, mode='r:gz') as tar:
        members = tar.getmembers()
        if sum(item.size for item in members) > 4 * MAX_PROFILE_BYTES:
            raise ValueError('Expanded profile too large')
        for item in members:
            if '..' in PurePosixPath(item.name).parts or (not item.isfile() and not item.isdir()) or not any(
                item.name == base or item.name.startswith(base + '/') for base in PROFILE
            ):
                raise ValueError('Invalid profile entry')
        tar.extractall(HOME, members=members, filter='data')


class Internal(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, code, body=b''):
        self.send_response(code)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        global desktop
        if self.path != '/initialize':
            return self.reply(404)
        with LOCK:
            if desktop is not None:
                return self.reply(204 if desktop.poll() is None else 503)
            try:
                length = int(self.headers.get('Content-Length', 0))
                if not 0 <= length <= MAX_PROFILE_BYTES:
                    return self.reply(413)
                if length:
                    restore(io.BytesIO(self.rfile.read(length)))
            except (EOFError, OSError, ValueError, tarfile.TarError):
                return self.reply(409)
            desktop = subprocess.Popen(['dbus-run-session', '--', '/opt/workspace/desktop.sh'])
            return self.reply(204)

    def do_GET(self):
        if self.path == '/health':
            return self.reply(204)
        with LOCK:
            if desktop is None or desktop.poll() is not None:
                return self.reply(503)
            if self.path == '/ready':
                try:
                    with create_connection(('127.0.0.1', 6080), timeout=1):
                        return self.reply(204)
                except OSError:
                    return self.reply(503)
            if self.path != '/checkpoint':
                return self.reply(404)
            with tempfile.TemporaryFile() as archive:
                try:
                    with tarfile.open(fileobj=archive, mode='w:gz', compresslevel=3) as tar:
                        for base in PROFILE:
                            if (HOME / base).is_dir():
                                tar.add(HOME / base, arcname=base,
                                        filter=lambda entry: entry if entry.isfile() or entry.isdir() else None)
                except OSError:
                    return self.reply(503)
                length = archive.tell()
                if length > MAX_PROFILE_BYTES:
                    return self.reply(413)
                archive.seek(0)
                return self.reply(200, archive.read())


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', 8080), Internal).serve_forever()

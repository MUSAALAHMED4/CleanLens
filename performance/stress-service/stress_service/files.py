"""Files to upload in a load test: real PNG / JPEG-named / PDF / binary files of a given
size, made once and reused (noise inside, so nothing compresses them on the way)."""

import random
import struct
import zlib
from pathlib import Path


def make_png(size_kb):
    """A valid PNG of about ``size_kb``, like a phone photo."""
    side = max(8, int((size_kb * 1024 / 3) ** 0.5))
    raw = b"".join(b"\x00" + random.randbytes(side * 3) for _ in range(side))

    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", side, side, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 1)) + chunk(b"IEND", b""))


def make_pdf(size_kb):
    """A valid one-page PDF of about ``size_kb``, like a scanned document."""
    payload = random.randbytes(max(1, int(size_kb)) * 1024)
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R >>",
        b"<< /Length 44 >>\nstream\nBT /F1 12 Tf 72 770 Td (Stress test) Tj ET\nendstream",
        b"<< /Length %d >>\nstream\n" % len(payload) + payload + b"\nendstream",
    ]
    out, offsets = bytearray(b"%PDF-1.4\n"), []
    for i, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return bytes(out)


def make_bin(size_kb):
    return random.randbytes(max(1, int(size_kb)) * 1024)


MAKERS = {"png": (make_png, "image/png"), "pdf": (make_pdf, "application/pdf"),
          "bin": (make_bin, "application/octet-stream")}


class FilePool:
    """Generated files by (type, size range): a few variants per range, picked at random
    for every upload, so sizes vary like real ones. ``max_bytes`` keeps every file under
    a server's limit."""

    def __init__(self, variants=5, max_bytes=None):
        self.variants = variants
        self.max_bytes = max_bytes
        self.cache = {}

    def _fit(self, make, kb):
        data = make(kb)
        while self.max_bytes and len(data) > self.max_bytes and kb > 64:
            kb -= 64
            data = make(kb)
        return data

    def get(self, spec):
        """``spec``: {"type": png|pdf|bin, "size_mb": 3 | [5, 10], "name": optional}
        or {"path": "file on disk"}. Returns (file name, bytes, content type)."""
        if "path" in spec:
            path = Path(spec["path"]).expanduser()
            key = ("path", str(path))
            if key not in self.cache:
                ctype = spec.get("content_type") or {
                    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".pdf": "application/pdf",
                }.get(path.suffix.lower(), "application/octet-stream")
                self.cache[key] = [(path.name, path.read_bytes(), ctype)]
            return random.choice(self.cache[key])
        kind = spec.get("type", "bin")
        size = spec.get("size_mb", 1)
        lo, hi = (size, size) if not isinstance(size, (list, tuple)) else (size[0], size[-1])
        key = (kind, lo, hi)
        if key not in self.cache:
            make, ctype = MAKERS[kind]
            n = 1 if lo == hi else self.variants
            sizes = [lo + (hi - lo) * i / max(1, n - 1) for i in range(n)]
            ext = {"bin": "bin"}.get(kind, kind)
            self.cache[key] = [(f"file.{ext}", self._fit(make, int(mb * 1024)), ctype) for mb in sizes]
        name, data, ctype = random.choice(self.cache[key])
        return spec.get("name", name), data, ctype

    def average_bytes(self, spec):
        self.get(spec)
        if "path" in spec:
            return len(self.cache[("path", str(Path(spec["path"]).expanduser()))][0][1])
        size = spec.get("size_mb", 1)
        lo, hi = (size, size) if not isinstance(size, (list, tuple)) else (size[0], size[-1])
        items = self.cache[(spec.get("type", "bin"), lo, hi)]
        return sum(len(d) for _, d, _ in items) / len(items)

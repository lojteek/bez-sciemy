"""Prywatny storage. Lokalnie: katalog + podpisane czasowo URL. Produkcja: S3 (MinIO/AWS) z presigned URL.
Każde zdjęcie przechodzi przez strip_metadata (usuwa EXIF/GPS)."""
import io
import os
import uuid
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

from ..config import get_settings
from ..security import sign_media

ALLOWED_IMAGE = {"image/jpeg", "image/png", "image/webp", "image/heic"}
ALLOWED_AUDIO = {"audio/m4a", "audio/mp4", "audio/aac", "audio/mpeg", "audio/x-m4a", "audio/webm"}  
MAX_BYTES = 12 * 1024 * 1024


def strip_metadata(data: bytes) -> tuple[bytes, str]:
    """Wczytaj, obróć wg EXIF, zapisz bez metadanych jako JPEG."""
    im = Image.open(io.BytesIO(data))
    im = ImageOps.exif_transpose(im)
    if im.mode not in ("RGB", "L"):
        im = im.convert("RGB")
    im.thumbnail((2048, 2048))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=86, optimize=True)  # bez exif=
    return out.getvalue(), "image/jpeg"


def blurred(data: bytes) -> bytes:
    im = Image.open(io.BytesIO(data)).convert("RGB")
    im.thumbnail((256, 256))
    im = im.filter(ImageFilter.GaussianBlur(18))
    out = io.BytesIO()
    im.save(out, "JPEG", quality=60)
    return out.getvalue()


def tiles_mask(data: bytes, level: int, grid: int = 4, seed: int = 0) -> bytes:
    """Zgadnij zdjęcie: odkryj `level` z grid*grid kafelków (deterministycznie wg seed)."""
    import random

    im = Image.open(io.BytesIO(data)).convert("RGB")
    im.thumbnail((720, 720))
    w, h = im.size
    order = list(range(grid * grid))
    random.Random(seed).shuffle(order)
    shown = set(order[:level])
    cover = Image.new("RGB", (w, h), (20, 20, 20))
    for i in shown:
        x, y = i % grid, i // grid
        box = (x * w // grid, y * h // grid, (x + 1) * w // grid, (y + 1) * h // grid)
        cover.paste(im.crop(box), box)
    out = io.BytesIO()
    cover.save(out, "JPEG", quality=80)
    return out.getvalue()


class LocalStorage:
    def __init__(self, root: str) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def put(self, data: bytes, ext: str) -> str:
        key = f"{uuid.uuid4().hex}.{ext}"
        (self.root / key).write_bytes(data)
        return key

    def get(self, key: str) -> bytes:
        return (self.root / os.path.basename(key)).read_bytes()

    def delete(self, key: str) -> None:
        p = self.root / os.path.basename(key)
        if p.exists():
            p.unlink()

    def url(self, key: str) -> str:
        exp, sig = sign_media(key)
        return f"{get_settings().public_base_url}/media/raw/{key}?exp={exp}&sig={sig}"


class S3Storage(LocalStorage):
    def __init__(self) -> None:
        import boto3

        s = get_settings()
        self.bucket = s.s3_bucket
        self.c = boto3.client("s3", endpoint_url=s.s3_endpoint or None, aws_access_key_id=s.s3_access_key,
                              aws_secret_access_key=s.s3_secret_key)

    def put(self, data: bytes, ext: str) -> str:
        key = f"{uuid.uuid4().hex}.{ext}"
        self.c.put_object(Bucket=self.bucket, Key=key, Body=data)
        return key

    def get(self, key: str) -> bytes:
        return self.c.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def delete(self, key: str) -> None:
        self.c.delete_object(Bucket=self.bucket, Key=key)

    def url(self, key: str) -> str:
        return self.c.generate_presigned_url("get_object", Params={"Bucket": self.bucket, "Key": key},
                                             ExpiresIn=get_settings().media_url_ttl_s)


_st: LocalStorage | None = None


def storage() -> LocalStorage:
    global _st
    if _st is None:
        s = get_settings()
        _st = S3Storage() if s.storage_backend == "s3" else LocalStorage(s.storage_dir)
    return _st

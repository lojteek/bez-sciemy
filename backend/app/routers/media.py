import uuid

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response

from ..adapters.storage import ALLOWED_AUDIO, ALLOWED_IMAGE, MAX_BYTES, storage, strip_metadata
from ..db import get_db
from ..deps import active_couple, current_user, err
from ..models import Media, User
from ..security import verify_media

router = APIRouter(prefix="/media", tags=["media"])


@router.post("")
async def upload(file: UploadFile = File(...), kind: str = Form("photo"), u: User = Depends(current_user), db=Depends(get_db)):
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise err(413, "too_large")
    mime = file.content_type or ""
    if kind in ("photo", "avatar"):
        if mime not in ALLOWED_IMAGE:
            raise err(415, "unsupported_type")
        try:
            data, mime = strip_metadata(data)  # usuwa EXIF/GPS
        except Exception as e:  # noqa: BLE001
            raise err(415, "unsupported_type") from e
        ext = "jpg"
    elif kind == "audio":
        if mime not in ALLOWED_AUDIO:
            raise err(415, "unsupported_type")
        ext = "webm" if mime == "audio/webm" else "m4a"
    else:
        raise err(400, "kind_invalid")
    r = await active_couple(db, u.id)
    key = storage().put(data, ext)
    m = Media(owner_id=u.id, couple_id=r[0].id if r and kind != "avatar" else None, key=key, mime=mime, size=len(data), kind=kind)
    db.add(m)
    await db.commit()
    return {"id": str(m.id), "url": storage().url(key)}


@router.get("/{mid}")
async def get_url(mid: uuid.UUID, u: User = Depends(current_user), db=Depends(get_db)):
    """Czasowy URL — tylko właściciel lub członek AKTYWNEJ pary, do której należy plik."""
    m = await db.get(Media, mid)
    if not m:
        raise err(404, "not_found")
    if m.owner_id != u.id:
        r = await active_couple(db, u.id)
        if not r or m.couple_id != r[0].id or m.kind == "blur_original":
            raise err(404, "not_found")
    return {"url": storage().url(m.key)}


@router.get("/raw/{key}")
async def raw(key: str, exp: int, sig: str):
    if not verify_media(key, exp, sig):
        raise err(403, "link_expired")
    try:
        data = storage().get(key)
    except FileNotFoundError as e:
        raise err(404, "not_found") from e
    mime = "audio/mp4" if key.endswith(".m4a") else "audio/webm" if key.endswith(".webm") else "image/jpeg"
    return Response(data, media_type=mime, headers={"Cache-Control": "private, max-age=60"})

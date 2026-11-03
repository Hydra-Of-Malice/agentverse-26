"""Test-only same-origin host matching Vercel's landing + /app + API routing."""
import os
from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import FileResponse

from server.app import app

LANDING = Path(os.environ["KAVACH_TEST_LANDING"]).resolve()
DASHBOARD = Path(os.environ["KAVACH_TEST_DASHBOARD"]).resolve()
app.router.routes[:] = [route for route in app.router.routes if getattr(route, "name", "") != "spa"]


@app.get("/{path:path}", include_in_schema=False)
async def website(path: str):
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404)
    dashboard = path == "app" or path.startswith("app/")
    base = DASHBOARD if dashboard else LANDING
    relative = path[4:] if path.startswith("app/") else "" if dashboard else path
    target = (base / relative).resolve()
    if base not in target.parents and target != base:
        raise HTTPException(404)
    if target.is_file():
        return FileResponse(target)
    return FileResponse(base / "index.html")

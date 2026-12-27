"""JSON error responses."""

from fastapi import APIRouter, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

router = APIRouter(prefix="/api", include_in_schema=False)


@router.get("/{path:path}")
async def unknown_path(path: str) -> None:
    """Answer unknown API paths with JSON instead of the frontend's 404 page."""
    raise HTTPException(404, "Not Found")


async def validation_error(request: Request, error: RequestValidationError) -> JSONResponse:
    """Standard 422 body without the echoed input, which is not always valid JSON or UTF-8."""
    detail = [{key: item[key] for key in ("type", "loc", "msg")} for item in error.errors()]
    return JSONResponse({"detail": detail}, status_code=422)

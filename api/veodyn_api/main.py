from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel

from veodyn_api.access_log import install_feed_token_redaction
from veodyn_api.errors import register_error_handlers


class Health(BaseModel):
    status: str


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    yield
    from veodyn_api.services.chat.runner import cancel_running_turns

    await cancel_running_turns()


def create_app() -> FastAPI:
    app = FastAPI(title="veodyn-api", version="0.1.0", lifespan=_lifespan)
    install_feed_token_redaction()
    register_error_handlers(app)

    @app.get("/health", response_model=Health, tags=["meta"])
    def health() -> Health:
        return Health(status="ok")

    _register_routers(app)
    return app


def _register_routers(app: FastAPI) -> None:
    from veodyn_api.extras import load_registrations
    from veodyn_api.registry import routers
    from veodyn_api.settings import get_settings

    load_registrations(get_settings().extra_modules)
    for router in routers():
        app.include_router(router)


app = create_app()

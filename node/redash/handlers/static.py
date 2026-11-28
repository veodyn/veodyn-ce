from flask import jsonify, redirect

from redash import settings
from redash.handlers import routes
from redash.handlers.base import org_scoped_rule


@routes.route(org_scoped_rule("/"), methods=["GET"])
def index(org_slug=None):
    if settings.UI_BASE_URL and settings.UI_BASE_URL != settings.HOST:
        return redirect(settings.UI_BASE_URL)

    return (
        jsonify(
            {
                "error": "no_ui_configured",
                "message": (
                    "This is the Redash API host; it does not serve a UI. "
                    "Set REDASH_UI_BASE_URL to the product UI's address."
                ),
            }
        ),
        404,
    )

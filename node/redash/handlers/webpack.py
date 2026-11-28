import json
import os

from flask import url_for

from redash import settings


def configure_webpack(app):
    app.extensions["webpack"] = {"assets": None}

    def get_asset(path):
        assets = app.extensions["webpack"]["assets"]
        if assets is None or app.debug:
            manifest_path = os.path.join(settings.STATIC_ASSETS_PATH, "asset-manifest.json")
            try:
                with open(manifest_path) as fp:
                    assets = json.load(fp)
            except IOError:
                assets = {}
            app.extensions["webpack"]["assets"] = assets
        return url_for("static", filename=assets.get(path, path))

    @app.context_processor
    def webpack_assets():
        return {"asset_url": get_asset}

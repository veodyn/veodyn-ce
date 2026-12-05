import requests

from redash import settings
from redash.utils import outbound_requests
from redash.utils.outbound_address import UnacceptableAddressException

__all__ = ["ConfiguredSession", "UnacceptableAddressException", "requests_or_advocate", "requests_session"]

requests_or_advocate = outbound_requests if settings.ENFORCE_PRIVATE_ADDRESS_BLOCK else requests


class ConfiguredSession(requests_or_advocate.Session):
    def request(self, *args, **kwargs):
        if not settings.REQUESTS_ALLOW_REDIRECTS:
            kwargs.update({"allow_redirects": False})
        return super().request(*args, **kwargs)


requests_session = ConfiguredSession()

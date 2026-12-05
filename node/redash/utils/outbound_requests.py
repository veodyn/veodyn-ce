import socket
from collections import OrderedDict

import requests
from requests import utils
from requests.adapters import DEFAULT_POOLBLOCK, HTTPAdapter
from requests.exceptions import (
    ConnectionError,
    HTTPError,
    RequestException,
    Timeout,
    TooManyRedirects,
    URLRequired,
)
from requests.models import PreparedRequest, Request, Response
from requests.status_codes import codes
from urllib3 import HTTPConnectionPool, HTTPSConnectionPool, PoolManager
from urllib3.connection import HTTPConnection, HTTPSConnection
from urllib3.exceptions import (
    ConnectTimeoutError,
    NameResolutionError,
    NewConnectionError,
)

from redash.utils.outbound_address import (
    MountDisabledException,
    ProxyDisabledException,
    UnacceptableAddressException,
    create_guarded_connection,
)

__all__ = [
    "ConnectionError",
    "HTTPError",
    "PreparedRequest",
    "Request",
    "RequestException",
    "Response",
    "Session",
    "Timeout",
    "TooManyRedirects",
    "URLRequired",
    "UnacceptableAddressException",
    "codes",
    "delete",
    "get",
    "head",
    "options",
    "patch",
    "post",
    "put",
    "request",
    "utils",
]


def _guarded_new_conn(self):
    try:
        return create_guarded_connection(
            self._dns_host, self.port, self.timeout, self.source_address, self.socket_options
        )
    except socket.gaierror as exc:
        raise NameResolutionError(self.host, self, exc) from exc
    except socket.timeout as exc:
        raise ConnectTimeoutError(
            self, f"Connection to {self.host} timed out. (connect timeout={self.timeout})"
        ) from exc
    except OSError as exc:
        raise NewConnectionError(self, f"Failed to establish a new connection: {exc}") from exc


class GuardedHTTPConnection(HTTPConnection):
    _new_conn = _guarded_new_conn


class GuardedHTTPSConnection(HTTPSConnection):
    _new_conn = _guarded_new_conn


class GuardedHTTPConnectionPool(HTTPConnectionPool):
    ConnectionCls = GuardedHTTPConnection


class GuardedHTTPSConnectionPool(HTTPSConnectionPool):
    ConnectionCls = GuardedHTTPSConnection


class GuardedPoolManager(PoolManager):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.pool_classes_by_scheme = {"http": GuardedHTTPConnectionPool, "https": GuardedHTTPSConnectionPool}


class GuardedHTTPAdapter(HTTPAdapter):
    def init_poolmanager(self, connections, maxsize, block=DEFAULT_POOLBLOCK, **pool_kwargs):
        self._pool_connections = connections
        self._pool_maxsize = maxsize
        self._pool_block = block
        self.poolmanager = GuardedPoolManager(num_pools=connections, maxsize=maxsize, block=block, **pool_kwargs)

    def proxy_manager_for(self, proxy, **proxy_kwargs):
        raise ProxyDisabledException("proxies cannot be used through the outbound address guard")


class Session(requests.Session):
    __attrs__ = requests.Session.__attrs__ + ["_mount_open"]

    def __init__(self, *args, **kwargs):
        self._mount_open = True
        super().__init__(*args, **kwargs)
        self.adapters = OrderedDict()
        self.mount("http://", GuardedHTTPAdapter())
        self.mount("https://", GuardedHTTPAdapter())
        self._mount_open = False

    def mount(self, prefix, adapter):
        if not self._mount_open:
            raise MountDisabledException("mount() is disabled so the address guard cannot be bypassed")
        super().mount(prefix, adapter)


def request(method, url, **kwargs):
    with Session() as session:
        return session.request(method=method, url=url, **kwargs)


def get(url, **kwargs):
    kwargs.setdefault("allow_redirects", True)
    return request("get", url, **kwargs)


def options(url, **kwargs):
    kwargs.setdefault("allow_redirects", True)
    return request("options", url, **kwargs)


def head(url, **kwargs):
    kwargs.setdefault("allow_redirects", False)
    return request("head", url, **kwargs)


def post(url, data=None, json=None, **kwargs):
    return request("post", url, data=data, json=json, **kwargs)


def put(url, data=None, **kwargs):
    return request("put", url, data=data, **kwargs)


def patch(url, data=None, **kwargs):
    return request("patch", url, data=data, **kwargs)


def delete(url, **kwargs):
    return request("delete", url, **kwargs)

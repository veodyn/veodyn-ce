import http.server
import socket
import threading
from unittest import TestCase

import mock
import pytest

from redash.utils.requests_session import (
    ConfiguredSession,
    UnacceptableAddressException,
    requests_or_advocate,
    requests_session,
)

BLOCKED_LITERALS = [
    "127.0.0.1",
    "127.10.20.30",
    "10.0.0.1",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "192.88.99.1",
    "[::1]",
    "[fe80::1]",
    "[fc00::1]",
    "[::ffff:127.0.0.1]",
    "[::ffff:10.0.0.1]",
    "[2606:4700:4700::1111]",
]

ALLOWED_PORTS = [80, 443, 8000, 8080, 8443]


class _OkHandler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"reached")

    def log_message(self, format, *args):
        pass


class LocalServer:
    def __enter__(self):
        self.server = http.server.HTTPServer(("127.0.0.1", 0), _OkHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.port = self.server.server_address[1]
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()


def _resolving_to(*addresses):
    real = socket.getaddrinfo

    def fake(host, port, *args, **kwargs):
        if host != "rebind.example":
            return real(host, port, *args, **kwargs)
        records = []
        for address in addresses:
            if ":" in address:
                records.append((socket.AF_INET6, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", (address, port, 0, 0)))
            else:
                records.append((socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP, "", (address, port)))
        return records

    return fake


def _refused(url, timeout=2):
    try:
        ConfiguredSession().get(url, timeout=timeout)
    except UnacceptableAddressException:
        return True
    except requests_or_advocate.RequestException:
        return False
    return False


class TestOutboundAddressGuard(TestCase):
    def test_the_shared_module_session_is_guarded(self):
        with LocalServer() as local:
            with self.assertRaises(UnacceptableAddressException):
                requests_session.get(f"http://127.0.0.1:{local.port}/", timeout=5)

    def test_a_reachable_loopback_server_is_refused_through_the_session(self):
        with LocalServer() as local:
            with self.assertRaises(UnacceptableAddressException):
                ConfiguredSession().get(f"http://127.0.0.1:{local.port}/", timeout=5)

    def test_a_reachable_loopback_server_is_refused_through_the_module_get(self):
        with LocalServer() as local:
            with self.assertRaises(UnacceptableAddressException):
                requests_or_advocate.get(f"http://127.0.0.1:{local.port}/", timeout=5)

    def test_a_fresh_module_session_is_guarded(self):
        with LocalServer() as local:
            with self.assertRaises(UnacceptableAddressException):
                requests_or_advocate.Session().get(f"http://127.0.0.1:{local.port}/", timeout=5)

    def test_localhost_by_name_is_refused(self):
        with LocalServer() as local:
            with self.assertRaises(UnacceptableAddressException):
                ConfiguredSession().get(f"http://localhost:{local.port}/", timeout=5)

    def test_a_name_that_resolves_to_loopback_is_refused(self):
        with LocalServer() as local, mock.patch("socket.getaddrinfo", _resolving_to("127.0.0.1")):
            with self.assertRaises(UnacceptableAddressException):
                ConfiguredSession().get(f"http://rebind.example:{local.port}/", timeout=5)

    def test_a_name_that_resolves_to_the_metadata_address_is_refused(self):
        with mock.patch("socket.getaddrinfo", _resolving_to("169.254.169.254")):
            with self.assertRaises(UnacceptableAddressException):
                ConfiguredSession().get("http://rebind.example/latest/meta-data/", timeout=5)

    def test_a_name_with_one_private_and_no_public_record_is_refused(self):
        with mock.patch("socket.getaddrinfo", _resolving_to("10.0.0.5", "192.168.0.5")):
            with self.assertRaises(UnacceptableAddressException):
                ConfiguredSession().get("http://rebind.example/", timeout=5)

    def test_https_to_a_private_address_is_refused(self):
        with self.assertRaises(UnacceptableAddressException):
            ConfiguredSession().get("https://10.0.0.1/", timeout=5)

    def test_redirects_stay_off_by_default(self):
        session = requests_session
        with mock.patch.object(type(session).__mro__[1], "request", return_value="sent") as sent:
            session.request("GET", "http://example.com/")
        self.assertIs(sent.call_args.kwargs["allow_redirects"], False)

    def test_another_adapter_cannot_be_mounted(self):
        with self.assertRaises(Exception):
            requests_or_advocate.Session().mount("http://", requests_or_advocate.Session().get_adapter("http://"))

    def test_proxies_are_refused(self):
        with self.assertRaises(NotImplementedError):
            ConfiguredSession().get("http://example.com/", proxies={"http": "http://1.1.1.1:8080"}, timeout=2)


@pytest.mark.parametrize("host", BLOCKED_LITERALS)
def test_a_private_or_special_address_literal_is_refused(host):
    with pytest.raises(UnacceptableAddressException):
        ConfiguredSession().get(f"http://{host}/", timeout=5)


@pytest.mark.parametrize("port", ALLOWED_PORTS)
def test_a_public_address_on_an_allowed_port_is_not_refused(port):
    with mock.patch("socket.getaddrinfo", _resolving_to("1.1.1.1")):
        assert not _refused(f"http://rebind.example:{port}/")


@pytest.mark.parametrize("port", [9, 22, 25, 5432, 6379])
def test_a_public_address_on_any_other_port_is_refused(port):
    with mock.patch("socket.getaddrinfo", _resolving_to("1.1.1.1")):
        assert _refused(f"http://rebind.example:{port}/")


def test_a_name_with_a_private_and_a_public_record_never_connects_to_the_private_one():
    connected = []
    real_connect = socket.socket.connect

    def recording_connect(sock, address):
        connected.append(address[0])
        return real_connect(sock, address)

    with mock.patch("socket.getaddrinfo", _resolving_to("10.0.0.5", "1.1.1.1")), mock.patch.object(
        socket.socket, "connect", recording_connect
    ):
        _refused("http://rebind.example/")
    assert "10.0.0.5" not in connected


class _RedirectHandler(http.server.BaseHTTPRequestHandler):
    served = []

    def do_GET(self):
        self.served.append(self.path)
        self.send_response(302)
        self.send_header("Location", "http://127.0.0.1/")
        self.end_headers()

    def log_message(self, format, *args):
        pass


def test_a_redirect_from_an_allowed_host_to_a_private_address_is_refused():
    from redash.utils import outbound_address

    server = http.server.HTTPServer(("127.0.0.1", 0), _RedirectHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    real = outbound_address.allowed_addresses

    def first_hop_only(host, port):
        return ["127.0.0.1"] if host == "rebind.example" else real(host, port)

    try:
        with mock.patch.object(outbound_address, "allowed_addresses", first_hop_only):
            with pytest.raises(UnacceptableAddressException):
                requests_or_advocate.get(f"http://rebind.example:{server.server_address[1]}/first-hop", timeout=5)
        assert _RedirectHandler.served == ["/first-hop"]
    finally:
        server.shutdown()
        server.server_close()


def test_this_hosts_own_interface_address_is_refused():
    import ipaddress

    from redash.utils import outbound_address

    with mock.patch("socket.getaddrinfo", _resolving_to("1.1.1.1")), mock.patch.object(
        outbound_address, "local_interface_networks", return_value=[ipaddress.ip_network("1.1.1.1/32")]
    ):
        assert _refused("http://rebind.example/")

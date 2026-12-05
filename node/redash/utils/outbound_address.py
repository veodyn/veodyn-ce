import ipaddress
import socket

import psutil
from urllib3.util.connection import create_connection

ALLOWED_PORTS = frozenset({80, 443, 8000, 8080, 8443})
SIX_TO_FOUR_RELAY = ipaddress.ip_network("192.88.99.0/24")


class UnacceptableAddressException(Exception):
    pass


class ProxyDisabledException(NotImplementedError):
    pass


class MountDisabledException(Exception):
    pass


def local_interface_networks():
    networks = []
    for addresses in psutil.net_if_addrs().values():
        for address in addresses:
            if address.family in (socket.AF_INET, socket.AF_INET6):
                networks.append(ipaddress.ip_network(address.address.split("%")[0]))
    return networks


def is_ip_allowed(ip, local_networks):
    if ip.version != 4:
        return False
    if any(ip in network for network in local_networks):
        return False
    if not ip.is_global:
        return False
    return not (
        ip.is_link_local
        or ip.is_loopback
        or ip.is_multicast
        or ip.is_private
        or ip.is_reserved
        or ip.is_unspecified
        or ip in SIX_TO_FOUR_RELAY
    )


def allowed_addresses(host, port):
    if port not in ALLOWED_PORTS:
        return []
    records = socket.getaddrinfo(host, port, 0, socket.SOCK_STREAM)
    if not records:
        raise OSError("getaddrinfo returns an empty list")
    local_networks = local_interface_networks()
    addresses = []
    for record in records:
        ip = ipaddress.ip_address(record[4][0].split("%")[0])
        if is_ip_allowed(ip, local_networks) and ip.exploded not in addresses:
            addresses.append(ip.exploded)
    return addresses


def create_guarded_connection(host, port, timeout, source_address=None, socket_options=None):
    addresses = allowed_addresses(host, port)
    if not addresses:
        raise UnacceptableAddressException((host, port))
    error = None
    for address in addresses:
        try:
            return create_connection(
                (address, port), timeout, source_address=source_address, socket_options=socket_options
            )
        except OSError as exc:
            error = exc
    raise error

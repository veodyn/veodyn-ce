import binascii
import codecs
import io
import struct
import zipfile
from unittest.mock import patch

from redash.query_runner.gtfs_static import GtfsStatic
from tests.query_runner.gtfs_realtime_fixtures import fake_response

FEED_URL = "https://transit.example.org/gtfs/feed.zip"
ZIP_STORED = zipfile.ZIP_STORED

STOPS = "stop_id,stop_name,stop_lat,stop_lon\nS1,Central Station,10.0562,20.2365\nS2,7th St,10.0485,20.2587\n"
ROUTES = "route_id,route_short_name,route_type\n12,Twelve,3\n14,Fourteen,3\n"
TRIPS = "route_id,service_id,trip_id\n12,WD,t1\n14,WD,t2\n12,SU,t3\n14,SU,t4\n"

DEFAULT_MEMBERS = {"stops.txt": STOPS, "routes.txt": ROUTES, "trips.txt": TRIPS}


def build_archive(members=None, bom=False, compression=zipfile.ZIP_DEFLATED):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression) as archive:
        for name, text in (DEFAULT_MEMBERS if members is None else members).items():
            body = text.encode("utf-8")
            archive.writestr(name, codecs.BOM_UTF8 + body if bom else body)
    return buffer.getvalue()


def forge_declared_size(body, size, payload):
    raw = bytearray(body)
    start = raw.rindex(b"PK\x01\x02")
    raw[start + 16 : start + 20] = struct.pack("<I", binascii.crc32(payload[:size]) & 0xFFFFFFFF)
    raw[start + 24 : start + 28] = struct.pack("<I", size)
    return bytes(raw)


class BoundedLines:
    def __init__(self, lines, limit):
        self.lines = iter(lines)
        self.limit = limit
        self.read = 0

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False

    def __iter__(self):
        return self

    def __next__(self):
        line = next(self.lines)
        self.read += 1
        if self.read > self.limit:
            raise AssertionError(f"the row source was advanced to line {self.read}, past the {self.limit} needed")
        return line


def run_query(query, body=None, config=None, raise_error=None):
    runner = GtfsStatic({"gtfs_url": FEED_URL, **(config or {})})
    with patch("redash.query_runner.gtfs_static.requests.get") as get:
        get.return_value = fake_response(build_archive() if body is None else body, raise_error=raise_error)
        data, error = runner.run_query(query, None)
    return data, error, get


def column_types(data):
    return {column["name"]: column["type"] for column in data["columns"]}

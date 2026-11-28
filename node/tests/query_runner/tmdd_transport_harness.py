import json
import unittest
from unittest import mock

from redash.query_runner import tmdd_transport
from redash.query_runner.tmdd import TMDD
from tests.query_runner.tmdd_fixtures import ONE_DEVICE_AT_KNOWN_COORDS

BASE = {"endpoint_url": "https://c2c.example.org/tmdd", "organization_id": "ORG-1"}

INVENTORY = ONE_DEVICE_AT_KNOWN_COORDS.encode()

SOAP_FAULT_TEXT = (
    '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault>'
    "<faultcode>soap:Client</faultcode><faultstring>Unknown organization ORG-1</faultstring>"
    "</soap:Fault></soap:Body></soap:Envelope>"
)
SOAP_FAULT_BODY = SOAP_FAULT_TEXT.encode()


class FakeResponse:
    def __init__(self, status_code=200, body=b"", headers=None, chunks=None):
        self.status_code = status_code
        self.headers = {"Content-Type": "text/xml; charset=utf-8"} if headers is None else headers
        self.body = body
        self.chunks = chunks
        self.closed = False
        self.chunks_read = 0

    def iter_content(self, chunk_size):
        source = self.chunks
        if source is None:
            source = (self.body[at : at + chunk_size] for at in range(0, len(self.body), chunk_size))
        for chunk in source:
            assert not self.closed, "the body was read after the response was closed"
            self.chunks_read += 1
            yield chunk

    def close(self):
        self.closed = True

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        self.close()


class TransportCase(unittest.TestCase):
    def run_with(self, response, query='{"resource": "dms_inventory"}', **configuration):
        runner = TMDD(dict(BASE, **configuration))
        with mock.patch.object(tmdd_transport.requests, "post", return_value=response) as post:
            data, error = runner.run_query(query, None)
        self.post = post
        self.response = response
        return data, error

    def kwargs(self, **configuration):
        self.run_with(FakeResponse(body=INVENTORY), **configuration)
        return self.post.call_args.kwargs

    def published_text(self, response, **configuration):
        query = json.dumps({"resource": "dms_inventory", "pubsub_channel": "feed:dms"})
        runner = TMDD(dict(BASE, **configuration))
        with mock.patch.object(tmdd_transport.requests, "post", return_value=response):
            with mock.patch.object(TMDD, "_publish_to_redis") as publish:
                data, error = runner.run_query(query, None)
        self.assertIsNone(error, f"the run failed before anything was published: {error}")
        self.assertIsNotNone(data)
        return publish.call_args.args[3]

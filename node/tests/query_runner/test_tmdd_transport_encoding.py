from tests.query_runner.tmdd_fixtures import ONE_DEVICE_AT_KNOWN_COORDS
from tests.query_runner.tmdd_transport_harness import (
    INVENTORY,
    SOAP_FAULT_TEXT,
    FakeResponse,
    TransportCase,
)

NO_CHARSET = {"Content-Type": "text/xml"}

LATIN_1_BODY = ('<?xml version="1.0" encoding="ISO-8859-1"?>' + ONE_DEVICE_AT_KNOWN_COORDS).replace(
    "I-5 NB MP 165", "Cañón Pass"
)


def utf_16(text, byte_order="little"):
    mark = "﻿"
    return (mark + text).encode("utf-16-le" if byte_order == "little" else "utf-16-be")


class TestTheFaultScanIsNotAnAsciiScan(TransportCase):
    def test_a_utf_16_fault_is_read_as_a_fault_and_not_as_a_bare_http_500(self):
        for byte_order in ("little", "big"):
            with self.subTest(byte_order=byte_order):
                response = FakeResponse(
                    status_code=500,
                    body=utf_16(SOAP_FAULT_TEXT, byte_order),
                    headers={"Content-Type": "text/xml; charset=utf-16"},
                )
                data, error = self.run_with(response)
                self.assertIsNone(data)
                self.assertIn("center returned a SOAP fault", error)
                self.assertIn("Unknown organization", error)

    def test_a_utf_16_fault_arriving_with_http_200_is_still_a_fault(self):
        _data, error = self.run_with(FakeResponse(status_code=200, body=utf_16(SOAP_FAULT_TEXT)))
        self.assertIn("Unknown organization", error)

    def test_a_utf_16_body_that_is_not_a_fault_is_not_reported_as_one(self):
        _data, error = self.run_with(
            FakeResponse(status_code=500, body=utf_16("<html>gateway error</html>")),
        )
        self.assertNotIn("SOAP fault", error)
        self.assertIn("500", error)


class TestTheCharsetTheTextIsDecodedWith(TransportCase):
    def test_the_declaration_is_honoured_when_the_header_omits_a_charset(self):
        published = self.published_text(
            FakeResponse(body=LATIN_1_BODY.encode("iso-8859-1"), headers=NO_CHARSET)
        )
        self.assertIn("Cañón Pass", published)

    def test_the_rows_were_right_all_along_which_is_why_this_hid(self):
        data, error = self.run_with(FakeResponse(body=LATIN_1_BODY.encode("iso-8859-1"), headers=NO_CHARSET))
        self.assertIsNone(error)
        self.assertEqual(data["rows"][0]["device_name"], "Cañón Pass")

    def test_an_explicit_header_charset_still_wins_over_the_declaration(self):
        body = LATIN_1_BODY.encode()
        published = self.published_text(
            FakeResponse(body=body, headers={"Content-Type": "text/xml; charset=utf-8"})
        )
        self.assertIn("Cañón Pass", published)

    def test_a_utf_16_body_with_no_header_charset_is_read_from_its_byte_order_mark(self):
        body = utf_16(LATIN_1_BODY.replace('encoding="ISO-8859-1"', 'encoding="UTF-16"'))
        published = self.published_text(FakeResponse(body=body, headers=NO_CHARSET))
        self.assertIn("Cañón Pass", published)

    def test_a_plain_utf_8_body_with_neither_is_still_read_as_utf_8(self):
        published = self.published_text(FakeResponse(body=INVENTORY, headers=NO_CHARSET))
        self.assertIn("DMS-001", published)

    def test_an_encoding_name_no_codec_matches_falls_back_instead_of_failing(self):
        published = self.published_text(
            FakeResponse(body=INVENTORY, headers={"Content-Type": "text/xml; charset=x-not-a-codec"})
        )
        self.assertIn("DMS-001", published)

import logging
import re
from xml.etree.ElementTree import ParseError

import requests

from redash.query_runner.tmdd_config import (
    DEFAULT_MAX_RECORDS,
    DEFAULT_MAX_RESPONSE_MB,
    SINCE_COLUMNS,
    parse_timestamp,
    positive_number,
)
from redash.query_runner.tmdd_request import ENVELOPE_NS, soap_action_header

__all__ = ["SOAP_CONTENT_TYPE", "TMDDTransportError", "apply_record_limits", "post_soap"]

logger = logging.getLogger(__name__)

SOAP_CONTENT_TYPE = "text/xml; charset=utf-8"

CHUNK_BYTES = 64 * 1024
BYTES_PER_MB = 1024 * 1024
SNIPPET_CHARS = 200

FAULT_MARKERS = (b"Fault", "Fault".encode("utf-16-le"), "Fault".encode("utf-16-be"))

BYTE_ORDER_MARKS = (
    (b"\xef\xbb\xbf", "utf-8-sig"),
    (b"\xff\xfe", "utf-16-le"),
    (b"\xfe\xff", "utf-16-be"),
)

DECLARED_ENCODING = re.compile(rb"""<\?xml[^>]*?encoding\s*=\s*["']([A-Za-z0-9_.:+-]+)["']""")
DECLARATION_BYTES = 200


class TMDDTransportError(Exception):
    pass


def _verify(config):
    bundle = (config.get("ca_bundle") or "").strip()
    if bundle:
        return bundle
    return bool(config.get("verify_tls", True))


def _number_label(number):
    return str(int(number)) if float(number) == int(number) else str(number)


def _header_charset(response):
    for part in response.headers.get("Content-Type", "").split(";")[1:]:
        key, _, value = part.partition("=")
        if key.strip().lower() == "charset":
            return value.strip().strip('"') or None
    return None


def _declared_charset(raw):
    for mark, encoding in BYTE_ORDER_MARKS:
        if raw.startswith(mark):
            return encoding
    found = DECLARED_ENCODING.match(raw[:DECLARATION_BYTES])
    return found.group(1).decode("ascii") if found else None


def _decode_body(raw, response):
    for candidate in (_header_charset(response), _declared_charset(raw), "utf-8"):
        if not candidate:
            continue
        try:
            return raw.decode(candidate, errors="replace")
        except LookupError:
            logger.warning("TMDD: the center named charset %r, which no codec matches", candidate)
    return raw.decode("utf-8", errors="replace")


def _snippet(raw):
    return " ".join(raw[: SNIPPET_CHARS * 4].decode("utf-8", errors="replace").split())[:SNIPPET_CHARS]


def _read_capped(response, max_bytes, label):
    chunks, total = [], 0
    for chunk in response.iter_content(CHUNK_BYTES):
        total += len(chunk)
        if total > max_bytes:
            response.close()
            raise TMDDTransportError(
                f"the response passed the {label} MB cap while it was still arriving, so it was "
                "abandoned. Raise 'Max Response Size (MB)' or narrow the query."
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _soap_fault(raw):
    if not any(marker in raw for marker in FAULT_MARKERS):
        return None
    from defusedxml.ElementTree import fromstring

    try:
        root = fromstring(raw)
    except (ParseError, ValueError):
        return None
    fault = root.find(f"{{{ENVELOPE_NS}}}Body/{{{ENVELOPE_NS}}}Fault")
    if fault is None:
        return None
    parts = [(fault.findtext(name) or "").strip() for name in ("faultcode", "faultstring")]
    return " ".join(part for part in parts if part) or "the fault carried no faultcode or faultstring"


def post_soap(config, body, timeout):
    megabytes = positive_number("max_response_mb", config.get("max_response_mb"), DEFAULT_MAX_RESPONSE_MB)
    headers = {"Content-Type": SOAP_CONTENT_TYPE, "SOAPAction": soap_action_header(config)}
    with requests.post(
        (config.get("endpoint_url") or "").strip(),
        data=body,
        headers=headers,
        timeout=timeout,
        verify=_verify(config),
        stream=True,
    ) as response:
        raw = _read_capped(response, int(megabytes * BYTES_PER_MB), _number_label(megabytes))
        fault = _soap_fault(raw)
        if fault is not None:
            raise TMDDTransportError(f"the center returned a SOAP fault: {fault}")
        if response.status_code >= 400:
            raise TMDDTransportError(f"the center returned HTTP {response.status_code}: {_snippet(raw)}")
        return raw, _decode_body(raw, response)


def _at_or_after(value, since):
    moment = parse_timestamp(value)
    return moment is None or moment >= since


def apply_record_limits(resource, records, config, params):
    max_records = positive_number("max_records", config.get("max_records"), DEFAULT_MAX_RECORDS)
    if len(records) > max_records:
        raise TMDDTransportError(
            f"the center returned {len(records)} records, over the max_records cap of "
            f"{_number_label(max_records)}. Raise 'Max Records' or narrow the query."
        )
    since = parse_timestamp(params.get("since"))
    if since is not None:
        records = [record for record in records if _at_or_after(record.get(SINCE_COLUMNS[resource]), since)]
    limit = params.get("limit")
    if limit is not None:
        records = records[:limit]
    return records

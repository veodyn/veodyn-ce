from tests.query_runner.tmdd_event_fixtures import (
    CONTENT_IN_BOTH_DETAILS,
    EVENT_WITH_EVERY_OPTIONAL_BLOCK_ABSENT,
)
from tests.query_runner.tmdd_fixture_parts import (
    ORG as _ORG,
)
from tests.query_runner.tmdd_fixture_parts import (
    TIME_1500 as _TIME_1500,
)
from tests.query_runner.tmdd_fixture_parts import (
    TIME_1530 as _TIME_1530,
)
from tests.query_runner.tmdd_fixture_parts import (
    message as _message,
)

KNOWN_GOOD_DMS_INVENTORY_REQUEST = '<tmdd:deviceInformationRequestMsg xmlns:tmdd="http://www.tmdd.org/303/messages"><organization-information><organization-id>ORG-1</organization-id></organization-information><device-type>dynamic message sign</device-type><device-information-type>device inventory</device-information-type></tmdd:deviceInformationRequestMsg>'

KNOWN_GOOD_EVENTS_REQUEST = '<tmdd:eventRequestMsg xmlns:tmdd="http://www.tmdd.org/303/messages"><request-header><organization-information><organization-id>O</organization-id></organization-information><message-type-id>1</message-type-id><message-type-version>1</message-type-version><message-time-stamp><date>20260807</date><time>153000</time></message-time-stamp></request-header><request-type><request-focus>all current events</request-focus></request-type></tmdd:eventRequestMsg>'


_FULL_DEVICE = (
    "<dms-inventory-item><device-inventory-header>"
    f"{_ORG}"
    "<device-id>DMS-001</device-id>"
    "<device-location><latitude>47606200</latitude><longitude>-122332100</longitude></device-location>"
    "<device-name>I-5 NB MP 165</device-name>"
    "<link-name>Interstate 5 northbound</link-name>"
    "<link-direction>n</link-direction>"
    "<route-designator>I-5</route-designator>"
    "</device-inventory-header><dms-sign-type>vmsFull</dms-sign-type></dms-inventory-item>"
)

_MINIMAL_DEVICE = (
    "<dms-inventory-item><device-inventory-header>"
    f"{_ORG}"
    "<device-id>DMS-002</device-id>"
    "<device-location><latitude>47500000</latitude><longitude>-122300000</longitude></device-location>"
    "<device-name>SR-520 EB MP 3</device-name>"
    "</device-inventory-header><dms-sign-type>vmsChar</dms-sign-type></dms-inventory-item>"
)

_LINK_NAME_ONLY_DEVICE = (
    "<dms-inventory-item><device-inventory-header>"
    f"{_ORG}"
    "<device-id>DMS-003</device-id>"
    "<device-location><latitude>47000000</latitude><longitude>-122000000</longitude></device-location>"
    "<device-name>SR-167 SB MP 20</device-name>"
    "<link-name>State Route 167</link-name>"
    "</device-inventory-header><dms-sign-type>vmsLine</dms-sign-type></dms-inventory-item>"
)

ONE_DEVICE_AT_KNOWN_COORDS = _message("dMSInventoryMsg", _FULL_DEVICE)

DEVICE_WITH_ROUTE_DESIGNATOR = ONE_DEVICE_AT_KNOWN_COORDS

DEVICE_WITH_ONLY_LINK_NAME = _message("dMSInventoryMsg", _LINK_NAME_ONLY_DEVICE)

SPARSE_FIRST_RECORD = _message("dMSInventoryMsg", _MINIMAL_DEVICE + _FULL_DEVICE)

ELEVEN_DEVICES = _message(
    "dMSInventoryMsg",
    "".join(_FULL_DEVICE.replace("DMS-001", f"DMS-{number:03d}") for number in range(1, 12)),
)


_LAST_COMM_TIME = f"<last-comm-time>{_TIME_1530}</last-comm-time>"


def _dms_status_item(device_status, extra_header="", current_message="ROAD WORK[nl]AHEAD", device_id="DMS-001"):
    message = "" if current_message is None else f"<current-message>{current_message}</current-message>"
    return (
        "<dms-status-item><device-status-header>"
        f"{_ORG}<device-id>{device_id}</device-id><device-status>{device_status}</device-status>{extra_header}"
        "</device-status-header>"
        f"{message}"
        "<message-beacon>1</message-beacon></dms-status-item>"
    )


OPER_STATUS_AS_INTEGER = _message("dMSStatusMsg", _dms_status_item("3"))
OPER_STATUS_AS_STRING = _message("dMSStatusMsg", _dms_status_item("out of service"))
WITH_LAST_COMM_TIME = _message("dMSStatusMsg", _dms_status_item("on", _LAST_COMM_TIME))

PADDED_MESSAGE_AND_PADDED_DEVICE_ID = _message(
    "dMSStatusMsg",
    _dms_status_item("on", current_message="  [jl3]  KEEP RIGHT  ", device_id="  DMS-001  "),
)
BLANK_CURRENT_MESSAGE = _message("dMSStatusMsg", _dms_status_item("on", current_message=""))

TWO_SIGNS_HALF_AN_HOUR_APART = _message(
    "dMSStatusMsg",
    _dms_status_item("on", f"<last-comm-time>{_TIME_1500}</last-comm-time>")
    + _dms_status_item("on", _LAST_COMM_TIME).replace("DMS-001", "DMS-002"),
)

CONFORMANT_FIXTURES = {
    "KNOWN_GOOD_DMS_INVENTORY_REQUEST": (KNOWN_GOOD_DMS_INVENTORY_REQUEST, "deviceInformationRequestMsg"),
    "KNOWN_GOOD_EVENTS_REQUEST": (KNOWN_GOOD_EVENTS_REQUEST, "eventRequestMsg"),
    "ONE_DEVICE_AT_KNOWN_COORDS": (ONE_DEVICE_AT_KNOWN_COORDS, "dMSInventoryMsg"),
    "DEVICE_WITH_ONLY_LINK_NAME": (DEVICE_WITH_ONLY_LINK_NAME, "dMSInventoryMsg"),
    "SPARSE_FIRST_RECORD": (SPARSE_FIRST_RECORD, "dMSInventoryMsg"),
    "ELEVEN_DEVICES": (ELEVEN_DEVICES, "dMSInventoryMsg"),
    "TWO_SIGNS_HALF_AN_HOUR_APART": (TWO_SIGNS_HALF_AN_HOUR_APART, "dMSStatusMsg"),
    "OPER_STATUS_AS_INTEGER": (OPER_STATUS_AS_INTEGER, "dMSStatusMsg"),
    "OPER_STATUS_AS_STRING": (OPER_STATUS_AS_STRING, "dMSStatusMsg"),
    "WITH_LAST_COMM_TIME": (WITH_LAST_COMM_TIME, "dMSStatusMsg"),
    "PADDED_MESSAGE_AND_PADDED_DEVICE_ID": (PADDED_MESSAGE_AND_PADDED_DEVICE_ID, "dMSStatusMsg"),
    "BLANK_CURRENT_MESSAGE": (BLANK_CURRENT_MESSAGE, "dMSStatusMsg"),
    "CONTENT_IN_BOTH_DETAILS": (CONTENT_IN_BOTH_DETAILS, "fEUMsg"),
    "EVENT_WITH_EVERY_OPTIONAL_BLOCK_ABSENT": (EVENT_WITH_EVERY_OPTIONAL_BLOCK_ABSENT, "fEUMsg"),
}

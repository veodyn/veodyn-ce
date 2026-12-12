from tests.query_runner.tmdd_event_fixtures import (
    CONTENT_IN_BOTH_DETAILS,
    EVENT_WITH_EVERY_OPTIONAL_BLOCK_ABSENT,
)
from tests.query_runner.tmdd_fixture_parts import TMDD_NS
from tests.query_runner.tmdd_fixtures import (
    ONE_DEVICE_AT_KNOWN_COORDS,
    OPER_STATUS_AS_STRING,
    WITH_LAST_COMM_TIME,
)

NO_CURRENT_MESSAGE_ELEMENT = WITH_LAST_COMM_TIME.replace(
    "<current-message>ROAD WORK[nl]AHEAD</current-message>", ""
)

NON_CONFORMANT_EMPTY_RESPONSE = '<tmdd:dMSInventoryMsg xmlns:tmdd="http://www.tmdd.org/303/messages"/>'

FOREIGN_NAMESPACE_RESPONSE = EVENT_WITH_EVERY_OPTIONAL_BLOCK_ABSENT.replace(
    TMDD_NS, "http://www.tmdd.org/304/messages"
)

DEFAULT_XMLNS_RESPONSE = CONTENT_IN_BOTH_DETAILS.replace(
    f'<tmdd:fEUMsg xmlns:tmdd="{TMDD_NS}">', f'<fEUMsg xmlns="{TMDD_NS}">'
).replace("</tmdd:fEUMsg>", "</fEUMsg>")

EVENT_WITH_UNKNOWN_SEVERITY_VALUE = CONTENT_IN_BOTH_DETAILS.replace(
    "<severity>major</severity>", "<severity>catastrophic</severity>"
)
EVENT_WITH_UNKNOWN_STATUS_VALUE = CONTENT_IN_BOTH_DETAILS.replace(
    "<status>confirmed</status>", "<status>pending</status>"
)
EVENT_WITH_UNKNOWN_DIRECTION_VALUE = CONTENT_IN_BOTH_DETAILS.replace(
    "<link-direction>n</link-direction>", "<link-direction>north</link-direction>"
)
EVENT_WITH_UNKNOWN_CATEGORY_VALUE = CONTENT_IN_BOTH_DETAILS.replace(
    "<event-category>current</event-category>", "<event-category>ongoing</event-category>"
)
DEVICE_STATUS_WITH_UNKNOWN_OPER_STATUS = OPER_STATUS_AS_STRING.replace(
    "<device-status>out of service</device-status>", "<device-status>degraded</device-status>"
)

DEVICE_WITH_UNKNOWN_DIRECTION_VALUE = ONE_DEVICE_AT_KNOWN_COORDS.replace(
    "<link-direction>n</link-direction>", "<link-direction>north</link-direction>"
)

DEVICE_AT_IMPOSSIBLE_LATITUDE = ONE_DEVICE_AT_KNOWN_COORDS.replace(
    "<latitude>47606200</latitude>", "<latitude>999000000</latitude>"
)
DEVICE_AT_IMPOSSIBLE_LONGITUDE = ONE_DEVICE_AT_KNOWN_COORDS.replace(
    "<longitude>-122332100</longitude>", "<longitude>-999000000</longitude>"
)
DEVICE_ONE_PAST_THE_LATITUDE_BOUND = ONE_DEVICE_AT_KNOWN_COORDS.replace(
    "<latitude>47606200</latitude>", "<latitude>90000001</latitude>"
)
DEVICE_ONE_PAST_THE_LONGITUDE_BOUND = ONE_DEVICE_AT_KNOWN_COORDS.replace(
    "<longitude>-122332100</longitude>", "<longitude>-180000001</longitude>"
)

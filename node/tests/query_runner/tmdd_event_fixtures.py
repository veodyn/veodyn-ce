from tests.query_runner.tmdd_fixture_parts import (
    TIME_1430,
    TIME_1500,
    TIME_1515,
    TIME_1530,
    TIME_1545,
    message,
)

_MESSAGE_HEADER = (
    "<message-header>"
    "<organization-sending><organization-id>WSDOT</organization-id></organization-sending>"
    "<message-type-version>1</message-type-version><message-number>1</message-number>"
    f"<message-time-stamp>{TIME_1530}</message-time-stamp>"
    "</message-header>"
)

_REFERENCE = (
    "<event-reference><event-id>EVT-000123</event-id><event-update>4</event-update>"
    f"<update-time>{TIME_1545}</update-time></event-reference>"
)

_INDICATORS = (
    "<event-indicators>"
    "<event-indicator><status>confirmed</status></event-indicator>"
    "<event-indicator><severity>major</severity></event-indicator>"
    "</event-indicators>"
)

_HEADLINE = (
    "<event-headline><headline>"
    "<accidents-and-incidents>injury accident</accidents-and-incidents>"
    "</headline></event-headline>"
)

_FIRST_DESCRIPTIONS = (
    "<event-descriptions>"
    "<event-description><additional-text><description>First description text</description></additional-text></event-description>"
    "<event-description><quantity><extent><length-affected>2</length-affected></extent></quantity></event-description>"
    "<event-description><additional-text><description>Third</description></additional-text></event-description>"
    "</event-descriptions>"
)

_FIRST_LOCATIONS = (
    "<event-locations>"
    "<event-location><location-on-link>"
    "<link-designator>I-5</link-designator><link-name>Interstate 5</link-name>"
    "<primary-location>"
    "<geo-location><latitude>47606200</latitude><longitude>-122332100</longitude></geo-location>"
    "<link-name>I-5 at Union St</link-name>"
    "</primary-location>"
    "<link-direction>n</link-direction>"
    "</location-on-link></event-location>"
    "<event-location><area-location>"
    "<area-id>KINGCOUNTY</area-id><area-name>King County</area-name>"
    "</area-location></event-location>"
    "</event-locations>"
)

_SECOND_DESCRIPTIONS = (
    "<event-descriptions>"
    "<event-description><additional-text><description>Second detail text</description></additional-text></event-description>"
    "</event-descriptions>"
)

_SECOND_LOCATIONS = (
    "<event-locations>"
    "<event-location><geo-location>"
    "<latitude>47000000</latitude><longitude>-122000000</longitude>"
    "</geo-location></event-location>"
    "</event-locations>"
)

_ELEMENT_DETAILS = (
    "<event-element-details>"
    "<event-element-detail>"
    "<event-category>current</event-category>"
    f"{_FIRST_DESCRIPTIONS}{_FIRST_LOCATIONS}"
    f"<event-times><update-time>{TIME_1500}</update-time><start-time>{TIME_1430}</start-time></event-times>"
    "</event-element-detail>"
    "<event-element-detail>"
    f"{_SECOND_DESCRIPTIONS}{_SECOND_LOCATIONS}"
    f"<event-times><update-time>{TIME_1515}</update-time></event-times>"
    "</event-element-detail>"
    "</event-element-details>"
)

_COMMENTS = "<event-comments><event-comment>Center comment on EVT-000123</event-comment></event-comments>"

CONTENT_IN_BOTH_DETAILS = message(
    "fEUMsg",
    "<FEU>" f"{_MESSAGE_HEADER}{_REFERENCE}{_INDICATORS}{_HEADLINE}{_ELEMENT_DETAILS}{_COMMENTS}" "</FEU>",
)

EVENT_WITH_EVERY_OPTIONAL_BLOCK_ABSENT = message("fEUMsg", f"<FEU>{_MESSAGE_HEADER}{_REFERENCE}</FEU>")

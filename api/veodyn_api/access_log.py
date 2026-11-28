import logging

REDACTED = "REDACTED"

FEED_PATH_PREFIX = "/public/feeds"

TOKEN_PARAM = "token"

ACCESS_LOGGER = "uvicorn.access"


def redact_feed_token(path: str) -> str:
    if not path.startswith(FEED_PATH_PREFIX):
        return path
    base, separator, query = path.partition("?")
    if not separator:
        return path
    pairs = []
    for pair in query.split("&"):
        name, equals, _value = pair.partition("=")
        pairs.append(f"{name}={REDACTED}" if name == TOKEN_PARAM and equals else pair)
    return f"{base}?{'&'.join(pairs)}"


class RedactFeedToken(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if not isinstance(record.args, tuple):
            return True
        record.args = tuple(
            redact_feed_token(argument) if isinstance(argument, str) else argument for argument in record.args
        )
        return True


def install_feed_token_redaction(logger_name: str = ACCESS_LOGGER) -> bool:
    logger = logging.getLogger(logger_name)
    if any(isinstance(existing, RedactFeedToken) for existing in logger.filters):
        return False
    logger.addFilter(RedactFeedToken())
    return True

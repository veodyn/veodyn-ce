import hashlib

from redash import redis_connection, settings

KEY_PREFIX = "login_failures"


def failure_key(org, email):
    digest = hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()
    return "{}:{}:{}".format(KEY_PREFIX, org.id, digest)


def is_locked(org, email):
    count = redis_connection.get(failure_key(org, email))
    return count is not None and int(count) >= settings.LOGIN_FAILURES_MAX


def record_failure(org, email):
    key = failure_key(org, email)
    pipeline = redis_connection.pipeline()
    pipeline.incr(key)
    pipeline.ttl(key)
    _, ttl = pipeline.execute()
    if ttl < 0:
        redis_connection.expire(key, settings.LOGIN_FAILURES_WINDOW_SECONDS)


def clear(org, email):
    redis_connection.delete(failure_key(org, email))

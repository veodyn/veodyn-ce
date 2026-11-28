import mock

from redash import limiter, redis_connection, settings
from redash.authentication import login_throttle
from tests import BaseTestCase

PASSWORD = "test1234"
WRONG_PASSWORD = "not-the-password"
MAX_FAILURES = 3


class TestLoginThrottle(BaseTestCase):
    def setUp(self):
        super().setUp()
        patcher = mock.patch.object(settings, "LOGIN_FAILURES_MAX", MAX_FAILURES)
        patcher.start()
        self.addCleanup(patcher.stop)

    def attempt(self, email, password, org=None):
        return self.post_request(
            "/login",
            data={"email": email, "password": password},
            org=org or self.factory.org,
        )

    def fail_repeatedly(self, email, times=MAX_FAILURES):
        for _ in range(times):
            response = self.attempt(email, WRONG_PASSWORD)
            self.assertEqual(response.status_code, 200)

    def assertLoggedIn(self, response):
        self.assertEqual(response.status_code, 302)

    def assertLockedOut(self, response):
        self.assertEqual(response.status_code, 429)
        self.assertIn(b"Too many sign-in attempts. Try again later.", response.data)

    def test_correct_password_is_refused_after_the_maximum_failures(self):
        user = self.factory.create_user()
        self.fail_repeatedly(user.email)

        self.assertLockedOut(self.attempt(user.email, PASSWORD))

    def test_locked_account_never_reaches_password_verification(self):
        user = self.factory.create_user()
        self.fail_repeatedly(user.email)

        with mock.patch("redash.models.User.verify_password") as verify:
            self.attempt(user.email, PASSWORD)

        verify.assert_not_called()

    def test_attempts_below_the_maximum_still_log_in(self):
        user = self.factory.create_user()
        self.fail_repeatedly(user.email, times=MAX_FAILURES - 1)

        self.assertLoggedIn(self.attempt(user.email, PASSWORD))

    def test_unknown_email_counts_the_same_way(self):
        email = "nobody@example.com"
        self.fail_repeatedly(email)

        self.assertLockedOut(self.attempt(email, WRONG_PASSWORD))

    def test_unknown_email_failures_are_not_distinguishable_from_known_ones(self):
        user = self.factory.create_user()
        known = self.attempt(user.email, WRONG_PASSWORD)
        unknown = self.attempt("nobody@example.com", WRONG_PASSWORD)

        self.assertEqual(known.status_code, unknown.status_code)
        self.assertIn(b"Wrong email or password.", unknown.data)

    def test_successful_login_clears_the_count(self):
        user = self.factory.create_user()
        self.fail_repeatedly(user.email, times=MAX_FAILURES - 1)
        self.assertLoggedIn(self.attempt(user.email, PASSWORD))
        self.client.get("/{}/logout".format(self.factory.org.slug))

        self.fail_repeatedly(user.email, times=MAX_FAILURES - 1)

        self.assertLoggedIn(self.attempt(user.email, PASSWORD))

    def test_counter_expires_after_the_window(self):
        user = self.factory.create_user()
        self.fail_repeatedly(user.email, times=1)

        key = login_throttle.failure_key(self.factory.org, user.email)
        ttl = redis_connection.ttl(key)

        self.assertGreater(ttl, 0)
        self.assertLessEqual(ttl, settings.LOGIN_FAILURES_WINDOW_SECONDS)

    def test_window_setting_controls_the_expiry(self):
        user = self.factory.create_user()
        with mock.patch.object(settings, "LOGIN_FAILURES_WINDOW_SECONDS", 5):
            self.fail_repeatedly(user.email, times=2)

        ttl = redis_connection.ttl(login_throttle.failure_key(self.factory.org, user.email))

        self.assertGreater(ttl, 0)
        self.assertLessEqual(ttl, 5)

    def test_window_is_not_extended_by_later_failures(self):
        user = self.factory.create_user()
        key = login_throttle.failure_key(self.factory.org, user.email)
        self.fail_repeatedly(user.email, times=1)
        redis_connection.expire(key, 7)

        self.fail_repeatedly(user.email, times=1)

        self.assertLessEqual(redis_connection.ttl(key), 7)

    def test_different_accounts_do_not_affect_each_other(self):
        locked = self.factory.create_user()
        other = self.factory.create_user()
        self.fail_repeatedly(locked.email)

        self.assertLockedOut(self.attempt(locked.email, PASSWORD))
        self.assertLoggedIn(self.attempt(other.email, PASSWORD))

    def test_same_email_in_different_orgs_is_counted_separately(self):
        other_org = self.factory.create_org()
        email = "shared@example.com"
        for _ in range(MAX_FAILURES):
            login_throttle.record_failure(self.factory.org, email)

        self.assertTrue(login_throttle.is_locked(self.factory.org, email))
        self.assertFalse(login_throttle.is_locked(other_org, email))

    def test_email_is_normalised_before_counting(self):
        user = self.factory.create_user()
        self.fail_repeatedly("  {}  ".format(user.email.upper()))

        self.assertLockedOut(self.attempt(user.email, PASSWORD))

    def test_raw_email_is_never_stored(self):
        user = self.factory.create_user()
        self.fail_repeatedly(user.email, times=1)

        keys = list(redis_connection.scan_iter("login_failures:*"))

        self.assertEqual(len(keys), 1)
        self.assertNotIn(user.email, keys[0])

    def test_throttle_applies_with_the_ip_limiter_disabled(self):
        user = self.factory.create_user()
        with mock.patch.object(settings, "RATELIMIT_ENABLED", False):
            limiter.enabled = False
            self.fail_repeatedly(user.email)
            response = self.attempt(user.email, PASSWORD)

        self.assertLockedOut(response)

    def test_get_requests_are_not_counted(self):
        user = self.factory.create_user()
        for _ in range(MAX_FAILURES + 1):
            self.get_request("/login", org=self.factory.org)

        self.assertLoggedIn(self.attempt(user.email, PASSWORD))

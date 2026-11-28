import hmac
import logging

from flask import abort, flash, redirect, render_template, request, url_for
from flask_login import current_user, login_required, login_user, logout_user
from itsdangerous import BadSignature, SignatureExpired
from sqlalchemy.orm.exc import NoResultFound

from redash import __version__, limiter, models, settings
from redash.authentication import (
    current_org,
    get_login_url,
    get_next_path,
    login_throttle,
)
from redash.authentication.account import (
    INVITE_SALT,
    RESET_SALT,
    VERIFY_SALT,
    password_stamp,
    send_password_reset_email,
    send_user_disabled_email,
    send_verify_email,
    validate_token,
)
from redash.handlers import routes
from redash.handlers.base import json_response, org_scoped_rule, token_fingerprint
from redash.security import csrf
from redash.version_check import get_latest_version

logger = logging.getLogger(__name__)


def get_google_auth_url(next_path):
    if settings.MULTI_ORG:
        google_auth_url = url_for("google_oauth.authorize_org", next=next_path, org_slug=current_org.slug)
    else:
        google_auth_url = url_for("google_oauth.authorize", next=next_path)
    return google_auth_url


def render_token_login_page(template, org_slug, token, invite):
    error_message = None
    # The token only opens the door it was minted for, and does not survive the
    # password it protects being set.
    try:
        user = _resolve_token_user(token, INVITE_SALT if invite else RESET_SALT)
    except NoResultFound:
        # Fingerprint, not the token: this line used to put a live account
        # credential into the log pipeline. The user id went with it, because
        # outside _resolve_token_user there is no parsed token to read it from.
        logger.exception("Bad user id in token. Token fingerprint=%s, org=%s", token_fingerprint(token), org_slug)
        error_message = "Your invite link is invalid. Bad user id in token. Please ask for a new one."
    except SignatureExpired:
        logger.exception("Token signature has expired. Fingerprint=%s, org=%s", token_fingerprint(token), org_slug)
        error_message = "Your invite link has expired. Please ask for a new one."
    except BadSignature:
        # Also the spent-token case: _resolve_token_user raises BadSignature
        # when the stamp no longer matches, so a used link reads as an invalid
        # one to the visitor while the traceback says which it really was.
        logger.exception("Bad signature for the token. Fingerprint=%s, org=%s", token_fingerprint(token), org_slug)
        error_message = "Your invite link is invalid. Bad signature. Please double-check the token."

    if not error_message and user.is_disabled:
        # The JSON reset endpoints already refused a disabled account. This is
        # the same rule on the HTML path, for both invite and reset.
        error_message = "This account has been disabled. Please contact an administrator."

    if error_message:
        return (
            render_template(
                "error.html",
                error_message=error_message,
            ),
            400,
        )

    if invite and user.details.get("is_invitation_pending") is False:
        return (
            render_template(
                "error.html",
                error_message=(
                    "This invitation has already been accepted. Please try resetting your password instead."
                ),
            ),
            400,
        )

    status_code = 200
    if request.method == "POST":
        if "password" not in request.form:
            flash("Bad Request")
            status_code = 400
        elif not request.form["password"]:
            flash("Cannot use empty password.")
            status_code = 400
        elif len(request.form["password"]) < 6:
            flash("Password length is too short (<6).")
            status_code = 400
        else:
            if invite or user.is_invitation_pending:
                user.is_invitation_pending = False
            user.hash_password(request.form["password"])
            models.db.session.add(user)
            login_user(user)
            models.db.session.commit()
            return redirect(url_for("redash.index", org_slug=org_slug))

    google_auth_url = get_google_auth_url(url_for("redash.index", org_slug=org_slug))

    return (
        render_template(
            template,
            show_google_openid=settings.GOOGLE_OAUTH_ENABLED,
            google_auth_url=google_auth_url,
            show_saml_login=current_org.get_setting("auth_saml_enabled"),
            show_remote_user_login=settings.REMOTE_USER_LOGIN_ENABLED,
            show_ldap_login=settings.LDAP_LOGIN_ENABLED,
            org_slug=org_slug,
            user=user,
        ),
        status_code,
    )


@routes.route(org_scoped_rule("/invite/<token>"), methods=["GET", "POST"])
def invite(token, org_slug=None):
    return render_token_login_page("invite.html", org_slug, token, True)


@routes.route(org_scoped_rule("/reset/<token>"), methods=["GET", "POST"])
def reset(token, org_slug=None):
    return render_token_login_page("reset.html", org_slug, token, False)


# ---------------------------------------------------------------------------
# JSON API endpoints for external admin frontends (e.g. luka_admin)
# These do NOT require authentication — the token itself is the credential.
# ---------------------------------------------------------------------------

def _resolve_token_user(token, salt):
    """Resolve a timed token to a User, raising on any error.

    Both halves of validation live here so that no endpoint can get one and
    miss the other: the signature and age come from validate_token under the
    caller's salt, and the password stamp is re-derived from the loaded user
    and compared.

    A stale stamp raises BadSignature rather than a type of its own, so every
    existing `except (SignatureExpired, BadSignature, NoResultFound)` treats a
    spent token exactly like a forged one, and no caller can forget to handle
    the new case.
    """
    user_id, stamp = validate_token(token, salt)
    org = current_org._get_current_object()
    user = models.User.get_by_id_and_org(user_id, org)
    if not hmac.compare_digest(stamp, password_stamp(user)):
        raise BadSignature("token predates a password change")
    return user


@routes.route(org_scoped_rule("/api/invite/<token>"), methods=["GET"])
@limiter.limit(settings.THROTTLE_PASS_RESET_PATTERN)
@csrf.exempt
def api_invite_get(token, org_slug=None):
    try:
        user = _resolve_token_user(token, INVITE_SALT)
    except SignatureExpired:
        return json_response({"error": "expired", "message": "Invite link has expired. Please ask for a new one."}), 400
    except (BadSignature, NoResultFound):
        return json_response({"error": "invalid", "message": "Invite link is invalid."}), 400

    if user.is_disabled:
        return json_response({"error": "disabled", "message": "This account has been disabled."}), 400

    if user.details.get("is_invitation_pending") is False:
        # Tuple form, like every other branch in this file. json_response takes
        # one argument, so passing the status positionally raised TypeError and
        # this branch answered 500 instead of the 400 it reads as.
        return (
            json_response(
                {
                    "error": "already_accepted",
                    "message": "Invitation already accepted. Try resetting your password instead.",
                }
            ),
            400,
        )

    return json_response({"user": {"name": user.name, "email": user.email}})


@routes.route(org_scoped_rule("/api/invite/<token>"), methods=["POST"])
@limiter.limit(settings.THROTTLE_PASS_RESET_PATTERN)
@csrf.exempt
def api_invite_post(token, org_slug=None):
    try:
        user = _resolve_token_user(token, INVITE_SALT)
    except (SignatureExpired, BadSignature, NoResultFound):
        return json_response({"error": "invalid", "message": "Invite link is invalid or expired."}), 400

    # The two guards its own GET sibling and the HTML path already had. This is
    # the handler that actually sets a password, so it is the one that mattered.
    # `is False` and not falsy: an account predating the flag has no key in
    # details at all, and that reads as pending rather than as accepted.
    if user.is_disabled:
        return json_response({"error": "disabled", "message": "This account has been disabled."}), 400

    if user.details.get("is_invitation_pending") is False:
        return (
            json_response(
                {
                    "error": "already_accepted",
                    "message": "Invitation already accepted. Try resetting your password instead.",
                }
            ),
            400,
        )

    data = request.get_json(force=True) or {}
    password = data.get("password", "")
    if len(password) < 6:
        return json_response({"error": "short_password", "message": "Password must be at least 6 characters."}), 400

    user.is_invitation_pending = False
    user.hash_password(password)
    models.db.session.add(user)
    models.db.session.commit()

    return json_response({"success": True})


@routes.route(org_scoped_rule("/api/reset/<token>"), methods=["GET"])
@limiter.limit(settings.THROTTLE_PASS_RESET_PATTERN)
@csrf.exempt
def api_reset_get(token, org_slug=None):
    try:
        user = _resolve_token_user(token, RESET_SALT)
    except SignatureExpired:
        return json_response({"error": "expired", "message": "Reset link has expired. Please request a new one."}), 400
    except (BadSignature, NoResultFound):
        return json_response({"error": "invalid", "message": "Reset link is invalid."}), 400

    if user.is_disabled:
        return json_response({"error": "disabled", "message": "This account has been disabled."}), 400

    return json_response({"user": {"name": user.name, "email": user.email}})


@routes.route(org_scoped_rule("/api/reset/<token>"), methods=["POST"])
@limiter.limit(settings.THROTTLE_PASS_RESET_PATTERN)
@csrf.exempt
def api_reset_post(token, org_slug=None):
    try:
        user = _resolve_token_user(token, RESET_SALT)
    except (SignatureExpired, BadSignature, NoResultFound):
        return json_response({"error": "invalid", "message": "Reset link is invalid or expired."}), 400

    if user.is_disabled:
        return json_response({"error": "disabled", "message": "This account has been disabled."}), 400

    data = request.get_json(force=True) or {}
    password = data.get("password", "")
    if len(password) < 6:
        return json_response({"error": "short_password", "message": "Password must be at least 6 characters."}), 400

    user.hash_password(password)
    models.db.session.add(user)
    models.db.session.commit()

    return json_response({"success": True})


@routes.route(org_scoped_rule("/verify/<token>"), methods=["GET"])
def verify(token, org_slug=None):
    try:
        user = _resolve_token_user(token, VERIFY_SALT)
    except (BadSignature, NoResultFound):
        logger.exception(
            "Failed to verify email verification token. Fingerprint=%s, org=%s", token_fingerprint(token), org_slug
        )
        return (
            render_template(
                "error.html",
                error_message="Your verification link is invalid. Please ask for a new one.",
            ),
            400,
        )

    user.is_email_verified = True
    models.db.session.add(user)
    models.db.session.commit()

    template_context = {"org_slug": org_slug} if settings.MULTI_ORG else {}
    next_url = url_for("redash.index", **template_context)

    return render_template("verify.html", next_url=next_url)


@routes.route(org_scoped_rule("/forgot"), methods=["GET", "POST"])
@limiter.limit(settings.THROTTLE_PASS_RESET_PATTERN)
def forgot_password(org_slug=None):
    if not current_org.get_setting("auth_password_login_enabled"):
        abort(404)

    submitted = False
    if request.method == "POST" and request.form["email"]:
        submitted = True
        email = request.form["email"]
        try:
            org = current_org._get_current_object()
            user = models.User.get_by_email_and_org(email, org)
            if user.is_disabled:
                send_user_disabled_email(user)
            else:
                send_password_reset_email(user)
        except NoResultFound:
            logging.error("No user found for forgot password: %s", email)

    return render_template("forgot.html", submitted=submitted)


@routes.route(org_scoped_rule("/verification_email/"), methods=["POST"])
def verification_email(org_slug=None):
    if not current_user.is_email_verified:
        send_verify_email(current_user, current_org)

    return json_response({"message": "Please check your email inbox in order to verify your email address."})


@routes.route(org_scoped_rule("/login"), methods=["GET", "POST"])
@limiter.limit(settings.THROTTLE_LOGIN_PATTERN)
def login(org_slug=None):
    # We intentionally use == as otherwise it won't actually use the proxy. So weird :O
    # noinspection PyComparisonWithNone
    if current_org == None and not settings.MULTI_ORG:  # noqa: E711
        return redirect("/setup")
    elif current_org == None:  # noqa: E711
        return redirect("/")

    index_url = url_for("redash.index", org_slug=org_slug)
    unsafe_next_path = request.args.get("next", index_url)
    next_path = get_next_path(unsafe_next_path)
    if current_user.is_authenticated:
        return redirect(next_path)

    status_code = 200
    if request.method == "POST" and current_org.get_setting("auth_password_login_enabled"):
        org = current_org._get_current_object()
        if login_throttle.is_locked(org, request.form["email"]):
            flash("Too many sign-in attempts. Try again later.")
            status_code = 429
        else:
            try:
                user = models.User.get_by_email_and_org(request.form["email"], org)
                if user and not user.is_disabled and user.verify_password(request.form["password"]):
                    login_throttle.clear(org, request.form["email"])
                    remember = "remember" in request.form
                    login_user(user, remember=remember)
                    return redirect(next_path)
                else:
                    login_throttle.record_failure(org, request.form["email"])
                    flash("Wrong email or password.")
            except NoResultFound:
                login_throttle.record_failure(org, request.form["email"])
                flash("Wrong email or password.")
    elif request.method == "POST" and not current_org.get_setting("auth_password_login_enabled"):
        flash("Password login is not enabled for your organization.")

    google_auth_url = get_google_auth_url(next_path)

    page = render_template(
        "login.html",
        org_slug=org_slug,
        next=next_path,
        email=request.form.get("email", ""),
        show_google_openid=settings.GOOGLE_OAUTH_ENABLED,
        google_auth_url=google_auth_url,
        show_password_login=current_org.get_setting("auth_password_login_enabled"),
        show_saml_login=current_org.get_setting("auth_saml_enabled"),
        show_remote_user_login=settings.REMOTE_USER_LOGIN_ENABLED,
        show_ldap_login=settings.LDAP_LOGIN_ENABLED,
    )

    return page, status_code


@routes.route(org_scoped_rule("/logout"))
def logout(org_slug=None):
    logout_user()
    return redirect(get_login_url(next=None))


def base_href():
    if settings.MULTI_ORG:
        base_href = url_for("redash.index", _external=True, org_slug=current_org.slug)
    else:
        base_href = url_for("redash.index", _external=True)

    return base_href


def date_time_format_config():
    date_format = current_org.get_setting("date_format")
    date_format_list = set(["DD/MM/YY", "MM/DD/YY", "YYYY-MM-DD", settings.DATE_FORMAT])
    time_format = current_org.get_setting("time_format")
    time_format_list = set(["HH:mm", "HH:mm:ss", "HH:mm:ss.SSS", settings.TIME_FORMAT])
    return {
        "dateFormat": date_format,
        "dateFormatList": list(date_format_list),
        "timeFormatList": list(time_format_list),
        "dateTimeFormat": "{0} {1}".format(date_format, time_format),
    }


def number_format_config():
    return {
        "integerFormat": current_org.get_setting("integer_format"),
        "floatFormat": current_org.get_setting("float_format"),
    }


def null_value_config():
    return {
        "nullValue": current_org.get_setting("null_value"),
    }


def client_config():
    if not current_user.is_api_user() and current_user.is_authenticated:
        client_config = {
            "newVersionAvailable": bool(get_latest_version()),
            "version": __version__,
        }
    else:
        client_config = {}

    if current_user.has_permission("admin") and current_org.get_setting("beacon_consent") is None:
        client_config["showBeaconConsentMessage"] = True

    defaults = {
        "allowScriptsInUserInput": settings.ALLOW_SCRIPTS_IN_USER_INPUT,
        "showPermissionsControl": current_org.get_setting("feature_show_permissions_control"),
        "hidePlotlyModeBar": current_org.get_setting("hide_plotly_mode_bar"),
        "disablePublicUrls": current_org.get_setting("disable_public_urls"),
        "multiByteSearchEnabled": current_org.get_setting("multi_byte_search_enabled"),
        "allowCustomJSVisualizations": settings.FEATURE_ALLOW_CUSTOM_JS_VISUALIZATIONS,
        "autoPublishNamedQueries": settings.FEATURE_AUTO_PUBLISH_NAMED_QUERIES,
        "extendedAlertOptions": settings.FEATURE_EXTENDED_ALERT_OPTIONS,
        "mailSettingsMissing": not settings.email_server_is_configured(),
        "dashboardRefreshIntervals": settings.DASHBOARD_REFRESH_INTERVALS,
        "queryRefreshIntervals": settings.QUERY_REFRESH_INTERVALS,
        "googleLoginEnabled": settings.GOOGLE_OAUTH_ENABLED,
        "ldapLoginEnabled": settings.LDAP_LOGIN_ENABLED,
        "pageSize": settings.PAGE_SIZE,
        "pageSizeOptions": settings.PAGE_SIZE_OPTIONS,
        "tableCellMaxJSONSize": settings.TABLE_CELL_MAX_JSON_SIZE,
    }

    client_config.update(defaults)
    client_config.update({"basePath": base_href()})
    client_config.update(date_time_format_config())
    client_config.update(number_format_config())
    client_config.update(null_value_config())

    return client_config


def messages():
    messages = []

    if not current_user.is_email_verified:
        messages.append("email-not-verified")

    if settings.ALLOW_PARAMETERS_IN_EMBEDS:
        messages.append("using-deprecated-embed-feature")

    return messages


@routes.route("/api/config", methods=["GET"])
def config(org_slug=None):
    return json_response({"org_slug": current_org.slug, "org_name": current_org.name, "client_config": client_config()})


@routes.route(org_scoped_rule("/api/session"), methods=["GET"])
@login_required
def session(org_slug=None):
    if current_user.is_api_user():
        user = {"permissions": [], "apiKey": current_user.id}
    else:
        user = {
            "profile_image_url": current_user.profile_image_url,
            "id": current_user.id,
            "name": current_user.name,
            "email": current_user.email,
            "groups": current_user.group_ids,
            "permissions": current_user.permissions,
        }

    return json_response(
        {
            "user": user,
            "messages": messages(),
            "org_slug": current_org.slug,
            "org_name": current_org.name,
            "client_config": client_config(),
        }
    )

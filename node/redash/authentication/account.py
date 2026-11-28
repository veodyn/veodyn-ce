import hashlib
import logging

from flask import render_template
from itsdangerous import URLSafeTimedSerializer

from redash import settings
from redash.tasks import send_mail
from redash.utils import base_url

logger = logging.getLogger(__name__)
serializer = URLSafeTimedSerializer(settings.SECRET_KEY)

INVITE_SALT = "invite"
RESET_SALT = "reset"
VERIFY_SALT = "verify"


def password_stamp(user):
    return hashlib.sha256((user.password_hash or "").encode()).hexdigest()[:16]


def invite_token(user, salt=INVITE_SALT):
    return serializer.dumps([str(user.id), password_stamp(user)], salt=salt)


def verify_link_for_user(user):
    token = invite_token(user, salt=VERIFY_SALT)
    verify_url = "{}/verify/{}".format(base_url(user.org), token)

    return verify_url


def invite_link_for_user(user):
    token = invite_token(user, salt=INVITE_SALT)
    invite_url = "{}/invite/{}".format(base_url(user.org), token)

    return invite_url


def reset_link_for_user(user):
    token = invite_token(user, salt=RESET_SALT)
    invite_url = "{}/reset/{}".format(base_url(user.org), token)

    return invite_url


def validate_token(token, salt):
    max_token_age = settings.INVITATION_TOKEN_MAX_AGE
    user_id, stamp = serializer.loads(token, max_age=max_token_age, salt=salt)
    return user_id, stamp


def send_verify_email(user, org):
    context = {"user": user, "verify_url": verify_link_for_user(user)}
    html_content = render_template("emails/verify.html", **context)
    text_content = render_template("emails/verify.txt", **context)
    subject = "{}, please verify your email address".format(user.name)

    send_mail.delay([user.email], subject, html_content, text_content)


def send_invite_email(inviter, invited, invite_url, org):
    context = dict(inviter=inviter, invited=invited, org=org, invite_url=invite_url, base_url=base_url(org))
    html_content = render_template("emails/invite.html", **context)
    text_content = render_template("emails/invite.txt", **context)
    subject = "{} invited you to join Redash".format(inviter.name)

    send_mail.delay([invited.email], subject, html_content, text_content)


def send_password_reset_email(user):
    reset_link = reset_link_for_user(user)
    context = dict(user=user, reset_link=reset_link)
    html_content = render_template("emails/reset.html", **context)
    text_content = render_template("emails/reset.txt", **context)
    subject = "Reset your password"

    send_mail.delay([user.email], subject, html_content, text_content)
    return reset_link


def send_user_disabled_email(user):
    html_content = render_template("emails/reset_disabled.html", user=user)
    text_content = render_template("emails/reset_disabled.txt", user=user)
    subject = "Your Redash account is disabled"

    send_mail.delay([user.email], subject, html_content, text_content)

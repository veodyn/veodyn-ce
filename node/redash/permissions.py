import functools
import hmac

from flask_login import current_user
from flask_restful import abort
from funcy import flatten

view_only = True
not_view_only = False

ACCESS_TYPE_VIEW = "view"
ACCESS_TYPE_MODIFY = "modify"
ACCESS_TYPE_DELETE = "delete"

ACCESS_TYPES = (ACCESS_TYPE_VIEW, ACCESS_TYPE_MODIFY, ACCESS_TYPE_DELETE)

PRODUCT_PERMISSIONS = [
    "publish_report",
    "publish_dashboard",
    "publish_visualization",
    "no_export_data",
]

SUPER_ADMIN_PERMISSIONS = ["super_admin"]


def assignable_permissions():
    from redash.models import Group

    return set(Group.DEFAULT_PERMISSIONS) | set(Group.ADMIN_PERMISSIONS) | set(PRODUCT_PERMISSIONS)


def restricted_permissions(user):
    if user.has_permission("super_admin"):
        return set()

    return set(SUPER_ADMIN_PERMISSIONS)


def holds_restricted_permission(user):
    return bool(set(SUPER_ADMIN_PERMISSIONS).intersection(user.permissions))


def restricted_holders(users):
    return {user.id for user in users if holds_restricted_permission(user)}


def rotate_promoted_api_keys(users, held_before):
    from redash.models import db

    for user in users:
        if user.id in held_before or not holds_restricted_permission(user):
            continue

        user.regenerate_api_key()
        db.session.add(user)


def validated_permissions(group, permissions, user):
    from redash.models import Group

    if permissions is None:
        return None

    if not isinstance(permissions, list) or not all(isinstance(p, str) for p in permissions):
        abort(400, message="permissions must be a list of strings.")

    current = set(group.permissions or [])
    requested = set(permissions)

    unknown = sorted(requested - current - assignable_permissions())
    if unknown:
        abort(400, message="Unknown permissions: {}.".format(", ".join(unknown)))

    forbidden = sorted((requested ^ current) & restricted_permissions(user))
    if forbidden:
        abort(403, message="Only a super admin can grant or revoke: {}.".format(", ".join(forbidden)))

    if "admin" in current and "admin" not in requested and group.type == Group.BUILTIN_GROUP:
        abort(400, message="Can't remove the admin permission from a built-in group.")

    return list(dict.fromkeys(permissions))


def blocked_permissions(user, permissions):
    return sorted(restricted_permissions(user).intersection(permissions or []))


def require_grantable_groups(org, user, group_ids):
    from redash.models import Group

    group_ids = list(group_ids)
    if not group_ids or not restricted_permissions(user):
        return

    groups = Group.query.filter(Group.org_id == org.id, Group.id.in_(group_ids))
    blocked = sorted({p for group in groups for p in blocked_permissions(user, group.permissions)})

    if blocked:
        abort(403, message="Only a super admin can change who holds: {}.".format(", ".join(blocked)))


def require_grantable_group_name(group, user, name):
    if name == group.name:
        return

    blocked = blocked_permissions(user, group.permissions)
    if blocked:
        abort(403, message="Only a super admin can rename a group holding: {}.".format(", ".join(blocked)))


def can_manage_account(actor, target):
    return actor.id == target.id or not blocked_permissions(actor, target.permissions)


def require_manageable_account(actor, target):
    if can_manage_account(actor, target):
        return

    blocked = blocked_permissions(actor, target.permissions)
    abort(403, message="Only a super admin can manage an account holding: {}.".format(", ".join(blocked)))


def lock_org_admin_state(org):
    from redash.models import Organization, db

    db.session.query(Organization).filter(Organization.id == org.id).with_for_update().one()
    db.session.expire_all()


def enabled_admin_count(org):
    from redash.models import Group, User

    admin_group_ids = [
        group.id for group in Group.query.filter(Group.org_id == org.id, Group.permissions.any("admin"))
    ]

    if not admin_group_ids:
        return 0

    return User.query.filter(
        User.org_id == org.id,
        User.disabled_at.is_(None),
        User.group_ids.overlap(admin_group_ids),
    ).count()


def require_remaining_admin(org, message):
    from redash.models import db

    if enabled_admin_count(org) > 0:
        return

    db.session.rollback()
    abort(400, message=message)


def token_is_revoked_by_archive(obj):
    return bool(getattr(obj, "is_archived", False))


def has_access(obj, user, need_view_only):
    if hasattr(obj, "api_key") and user.is_api_user():
        return has_access_to_object(obj, user.id, need_view_only)
    else:
        return has_access_to_groups(obj, user, need_view_only)


def secret_equal(left, right):
    if not left or not right:
        return False
    return hmac.compare_digest(str(left).encode("utf-8"), str(right).encode("utf-8"))


def has_access_to_object(obj, api_key, need_view_only):
    if token_is_revoked_by_archive(obj):
        return False

    if secret_equal(obj.api_key, api_key):
        return need_view_only
    elif hasattr(obj, "dashboard_api_keys"):
        return any(secret_equal(key, api_key) for key in obj.dashboard_api_keys) and need_view_only
    else:
        return False


def has_access_to_groups(obj, user, need_view_only):
    groups = obj.groups if hasattr(obj, "groups") else obj

    if "admin" in user.permissions:
        return True

    matching_groups = set(groups.keys()).intersection(user.group_ids)

    if not matching_groups:
        return False

    required_level = 1 if need_view_only else 2

    group_level = 1 if all(flatten([groups[group] for group in matching_groups])) else 2

    return required_level <= group_level


def require_access(obj, user, need_view_only):
    if not has_access(obj, user, need_view_only):
        abort(403)


class require_permissions:
    def __init__(self, permissions, allow_one=False):
        self.permissions = permissions
        self.allow_one = allow_one

    def __call__(self, fn):
        @functools.wraps(fn)
        def decorated(*args, **kwargs):
            if self.allow_one:
                has_permissions = any([current_user.has_permission(permission) for permission in self.permissions])
            else:
                has_permissions = current_user.has_permissions(self.permissions)

            if has_permissions:
                return fn(*args, **kwargs)
            else:
                abort(403)

        return decorated


def require_permission(permission):
    return require_permissions((permission,))


def require_any_of_permission(permissions):
    return require_permissions(permissions, True)


def require_admin(fn):
    return require_permission("admin")(fn)


def require_super_admin(fn):
    return require_permission("super_admin")(fn)


def has_permission_or_owner(permission, object_owner_id):
    return int(object_owner_id) == current_user.id or current_user.has_permission(permission)


def is_admin_or_owner(object_owner_id):
    return has_permission_or_owner("admin", object_owner_id)


def require_permission_or_owner(permission, object_owner_id):
    if not has_permission_or_owner(permission, object_owner_id):
        abort(403)


def require_admin_or_owner(object_owner_id):
    if not is_admin_or_owner(object_owner_id):
        abort(403, message="You don't have permission to edit this resource.")


def can_modify(obj, user):
    return is_admin_or_owner(obj.user_id) or user.has_access(obj, ACCESS_TYPE_MODIFY)


def require_object_modify_permission(obj, user):
    if not can_modify(obj, user):
        abort(403)

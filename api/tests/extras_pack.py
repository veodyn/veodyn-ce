from sqlalchemy.orm import Session

from veodyn_api.auth import Identity
from veodyn_api.errors import ErrorId
from veodyn_api.registry import ObjectType, register_object_type


def _allow(db: Session, identity: Identity, object_id: str) -> None:
    pass


register_object_type(
    ObjectType(
        kind="widget",
        not_found=ErrorId.DATASET_NOT_FOUND,
        taggable=True,
        favoritable=False,
        model=None,
        authorize_tag_write=_allow,
    )
)

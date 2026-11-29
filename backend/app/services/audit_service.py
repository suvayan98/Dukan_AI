import json
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.models import AuditLog


def write_audit_log(
    db: Session,
    *,
    shop_id: int,
    user_id: Optional[int],
    action: str,
    entity_type: str,
    entity_id: Optional[int] = None,
    details: Optional[Dict[str, Any]] = None,
) -> AuditLog:
    log = AuditLog(
        shop_id=shop_id,
        user_id=user_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=json.dumps(details, default=str) if details is not None else None,
    )
    db.add(log)
    return log

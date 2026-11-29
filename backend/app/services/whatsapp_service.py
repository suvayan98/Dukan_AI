import json
import re
from typing import Any, Dict, Optional
import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import WhatsAppLog


def normalize_phone(phone: Optional[str]) -> Optional[str]:
    if not phone:
        return None
    digits = re.sub(r"\D", "", phone)
    if not digits:
        return None
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def send_whatsapp_message(
    db: Session,
    *,
    shop_id: int,
    user_id: Optional[int],
    customer_id: Optional[int],
    message_type: str,
    phone: Optional[str],
    body_text: str,
) -> Dict[str, Any]:
    settings = get_settings()
    norm_phone = normalize_phone(phone)
    payload = {
        "messaging_product": "whatsapp",
        "to": norm_phone,
        "type": "text",
        "text": {"body": body_text},
    }

    if not settings.whatsapp_configured:
        msg = "WhatsApp Business Cloud API is not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env."
        log = WhatsAppLog(
            shop_id=shop_id,
            customer_id=customer_id,
            user_id=user_id,
            message_type=message_type,
            phone=norm_phone or phone,
            payload_json=json.dumps(payload),
            status="not_configured",
            error_message=msg,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return {
            "status": "not_configured",
            "message": msg,
            "log_id": log.id,
            "preview": body_text,
        }

    if not norm_phone:
        msg = "Customer phone number is missing or invalid."
        log = WhatsAppLog(
            shop_id=shop_id,
            customer_id=customer_id,
            user_id=user_id,
            message_type=message_type,
            phone=phone,
            payload_json=json.dumps(payload),
            status="failed",
            error_message=msg,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return {"status": "failed", "message": msg, "log_id": log.id}

    url = (
        f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/"
        f"{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
    )
    headers = {
        "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }

    try:
        resp = httpx.post(url, json=payload, headers=headers, timeout=10.0)
        data = resp.json() if resp.content else {}
        if resp.status_code in (200, 201):
            msg_id = None
            msgs = data.get("messages") or []
            if msgs and isinstance(msgs, list):
                msg_id = msgs[0].get("id")
            log = WhatsAppLog(
                shop_id=shop_id,
                customer_id=customer_id,
                user_id=user_id,
                message_type=message_type,
                phone=norm_phone,
                payload_json=json.dumps(payload),
                status="sent",
                provider_message_id=msg_id,
            )
            db.add(log)
            db.commit()
            db.refresh(log)
            return {
                "status": "sent",
                "message": "WhatsApp message sent",
                "provider_message_id": msg_id,
                "log_id": log.id,
            }
        err = data.get("error", {}).get("message") or f"HTTP {resp.status_code}"
        log = WhatsAppLog(
            shop_id=shop_id,
            customer_id=customer_id,
            user_id=user_id,
            message_type=message_type,
            phone=norm_phone,
            payload_json=json.dumps(payload),
            status="failed",
            error_message=err,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return {"status": "failed", "message": err, "log_id": log.id}
    except Exception as exc:
        err = str(exc)
        log = WhatsAppLog(
            shop_id=shop_id,
            customer_id=customer_id,
            user_id=user_id,
            message_type=message_type,
            phone=norm_phone,
            payload_json=json.dumps(payload),
            status="failed",
            error_message=err,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return {"status": "failed", "message": err, "log_id": log.id}

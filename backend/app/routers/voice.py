import os
import tempfile
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import get_settings
from app.database import get_db
from app.models import User, VoiceRecord
from app.schemas import (
    ExtractedData,
    VoiceCommandRequest,
    VoiceParseTextRequest,
    VoiceProcessResponse,
    VoiceRecordOut,
)
from app.services.ai_service import (
    detect_smart_command,
    extract_with_openai,
    parse_text_rule_based,
    transcribe_audio_openai,
)

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.post("/parse-text", response_model=VoiceProcessResponse)
def parse_voice_text(
    payload: VoiceParseTextRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    settings = get_settings()
    demo_mode = not settings.openai_configured

    if demo_mode:
        extracted_list, command_result, warnings = parse_text_rule_based(
            payload.text, db, current_user.shop_id
        )
    else:
        try:
            extracted_list, command_result, warnings = extract_with_openai(
                payload.text, db, current_user.shop_id
            )
        except Exception as exc:
            extracted_list, command_result, warnings = parse_text_rule_based(
                payload.text, db, current_user.shop_id
            )
            warnings.append(f"OpenAI fallback to local parser: {type(exc).__name__}")
            demo_mode = True

    primary = extracted_list[0] if extracted_list else ExtractedData()

    vr = VoiceRecord(
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        language=payload.language or "hi-IN",
        transcription=payload.text.strip(),
        extracted_json=primary.model_dump_json(),
        demo_mode=demo_mode,
        audio_filename=None,
        audio_deleted=True,
        status="processed",
    )
    db.add(vr)
    db.commit()
    db.refresh(vr)

    return VoiceProcessResponse(
        demo_mode=demo_mode,
        transcription=vr.transcription,
        voice_record_id=vr.id,
        extracted=primary,
        extracted_customers=extracted_list,
        command_result=command_result,
        warnings=warnings,
    )


@router.post("/command")
def execute_voice_command(
    payload: VoiceCommandRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cmd = detect_smart_command(payload.text, db, current_user.shop_id)
    if cmd is None:
        return {
            "recognized": False,
            "command_result": None,
            "message": "No smart command detected. Try 'Show today's sales' or 'Show Ramesh's balance'.",
        }
    return {"recognized": True, "command_result": cmd}


@router.post("/process", response_model=VoiceProcessResponse)
async def process_voice_audio(
    file: UploadFile = File(...),
    language: Optional[str] = Form(default="hi-IN"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    settings = get_settings()
    demo_mode = not settings.openai_configured
    suffix = os.path.splitext(file.filename or "recording.webm")[1] or ".webm"

    temp_path: Optional[str] = None
    audio_deleted = True
    retention_expires_at = None
    warnings: List[str] = []
    command_result = None

    try:
        content = await file.read()
        if not content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded audio file is empty",
            )

        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            temp_path = tmp.name

        if not demo_mode:
            try:
                transcription = transcribe_audio_openai(temp_path, language=language)
                extracted_list, command_result, warnings = extract_with_openai(
                    transcription, db, current_user.shop_id
                )
            except Exception as exc:
                demo_mode = True
                transcription = "Ramesh ne 2 kilo chawal 120 rupaye ka aur 1 litre tel 150 rupaye ka liya udhaar mein"
                extracted_list, command_result, warnings = parse_text_rule_based(
                    transcription, db, current_user.shop_id
                )
                warnings.append(f"OpenAI unavailable ({type(exc).__name__}); running Demo Mode sample.")
        else:
            transcription = "Ramesh ne 2 kilo chawal 120 rupaye ka aur 1 litre tel 150 rupaye ka liya udhaar mein"
            extracted_list, command_result, warnings = parse_text_rule_based(
                transcription, db, current_user.shop_id
            )
            warnings.append("Running in Demo Mode (OPENAI_API_KEY not configured).")

    finally:
        if temp_path and os.path.exists(temp_path):
            if settings.AUDIO_RETENTION_MINUTES <= 0:
                try:
                    os.remove(temp_path)
                    audio_deleted = True
                except OSError:
                    audio_deleted = False
            else:
                audio_deleted = False
                retention_expires_at = datetime.now(timezone.utc) + timedelta(
                    minutes=settings.AUDIO_RETENTION_MINUTES
                )

    primary = extracted_list[0] if extracted_list else ExtractedData()

    vr = VoiceRecord(
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        language=language or "hi-IN",
        transcription=transcription,
        extracted_json=primary.model_dump_json(),
        demo_mode=demo_mode,
        audio_filename=file.filename,
        audio_deleted=audio_deleted,
        retention_expires_at=retention_expires_at,
        status="processed",
    )
    db.add(vr)
    db.commit()
    db.refresh(vr)

    return VoiceProcessResponse(
        demo_mode=demo_mode,
        transcription=transcription,
        voice_record_id=vr.id,
        extracted=primary,
        extracted_customers=extracted_list,
        command_result=command_result,
        warnings=warnings,
    )


@router.get("/history", response_model=List[VoiceRecordOut])
def voice_history(
    limit: int = 30,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(VoiceRecord)
        .filter(VoiceRecord.shop_id == current_user.shop_id)
        .order_by(VoiceRecord.created_at.desc())
        .limit(min(limit, 100))
        .all()
    )

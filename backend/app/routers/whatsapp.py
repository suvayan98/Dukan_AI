from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.config import get_settings
from app.database import get_db
from app.models import Customer, Shop, Transaction, User, WhatsAppLog
from app.schemas import (
    WhatsAppLogOut,
    WhatsAppSendReceiptRequest,
    WhatsAppSendReminderRequest,
    WhatsAppShareBalanceRequest,
)
from app.services.whatsapp_service import send_whatsapp_message

router = APIRouter(prefix="/api/whatsapp", tags=["whatsapp"])


@router.get("/status")
def whatsapp_status(current_user: User = Depends(get_current_user)):
    settings = get_settings()
    return {
        "configured": settings.whatsapp_configured,
        "api_version": settings.WHATSAPP_API_VERSION,
    }


@router.get("/logs", response_model=List[WhatsAppLogOut])
def whatsapp_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(WhatsAppLog)
        .filter(WhatsAppLog.shop_id == current_user.shop_id)
        .order_by(WhatsAppLog.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )


@router.post("/send-receipt")
def send_receipt(
    payload: WhatsAppSendReceiptRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(
            Transaction.id == payload.transaction_id,
            Transaction.shop_id == current_user.shop_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")

    shop = db.query(Shop).filter(Shop.id == current_user.shop_id).first()
    customer = (
        db.query(Customer)
        .filter(Customer.id == tx.customer_id, Customer.shop_id == current_user.shop_id)
        .first()
        if tx.customer_id
        else None
    )
    phone = payload.phone or (customer.phone if customer else None)

    items_lines = "\n".join(
        f"- {i.product_name}: {float(i.quantity):g} {i.unit} x Rs.{float(i.unit_price):.2f} = Rs.{float(i.subtotal):.2f}"
        for i in tx.items
    )
    body = (
        f"*{shop.name if shop else 'DukaanVoice'} - Receipt #{tx.id}*\n"
        f"Customer: {tx.customer_name}\n"
        f"{items_lines}\n"
        f"Total: Rs.{float(tx.total_amount):.2f}\n"
        f"Paid: Rs.{float(tx.amount_paid):.2f}\n"
        f"Balance Due: Rs.{float(tx.amount_due):.2f}\n"
        f"Thank you for shopping with us!"
    )
    return send_whatsapp_message(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        customer_id=tx.customer_id,
        message_type="receipt",
        phone=phone,
        body_text=body,
    )


@router.post("/send-reminder")
def send_reminder(
    payload: WhatsAppSendReminderRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = (
        db.query(Customer)
        .filter(Customer.id == payload.customer_id, Customer.shop_id == current_user.shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    shop = db.query(Shop).filter(Shop.id == current_user.shop_id).first()
    phone = payload.phone or customer.phone
    body = payload.custom_message or (
        f"Namaste {customer.name}, gentle reminder from *{shop.name if shop else 'DukaanVoice'}*. "
        f"Your current outstanding udhaar balance is Rs.{float(customer.outstanding_balance):.2f}. "
        f"Please settle at your convenience. Thank you!"
    )
    return send_whatsapp_message(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        customer_id=customer.id,
        message_type="reminder",
        phone=phone,
        body_text=body,
    )


@router.post("/share-balance")
def share_balance(
    payload: WhatsAppShareBalanceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = (
        db.query(Customer)
        .filter(Customer.id == payload.customer_id, Customer.shop_id == current_user.shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    shop = db.query(Shop).filter(Shop.id == current_user.shop_id).first()
    phone = payload.phone or customer.phone
    body = (
        f"*{shop.name if shop else 'DukaanVoice'} - Account Summary*\n"
        f"Customer: {customer.name}\n"
        f"Total Purchases: Rs.{float(customer.total_purchases):.2f}\n"
        f"Total Paid: Rs.{float(customer.total_paid):.2f}\n"
        f"Outstanding Balance: Rs.{float(customer.outstanding_balance):.2f}\n"
        f"Loyalty Points: {customer.loyalty_points}"
    )
    return send_whatsapp_message(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        customer_id=customer.id,
        message_type="balance",
        phone=phone,
        body_text=body,
    )

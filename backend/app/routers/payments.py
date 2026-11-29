from datetime import datetime, time, timezone
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Customer, Payment, Transaction, User
from app.schemas import CustomerOut, PaymentCreate, PaymentOut
from app.services.audit_service import write_audit_log

router = APIRouter(tags=["payments"])


@router.get("/api/payments", response_model=List[PaymentOut])
def list_payments(
    customer_id: Optional[int] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Payment, Customer.name.label("customer_name"))
        .join(Customer, Payment.customer_id == Customer.id)
        .filter(Payment.shop_id == current_user.shop_id)
    )
    if customer_id is not None:
        query = query.filter(Payment.customer_id == customer_id)
    if date_from:
        try:
            dt_from = datetime.combine(
                datetime.fromisoformat(date_from[:10]).date(), time.min, tzinfo=timezone.utc
            )
            query = query.filter(Payment.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.combine(
                datetime.fromisoformat(date_to[:10]).date(), time.max, tzinfo=timezone.utc
            )
            query = query.filter(Payment.created_at <= dt_to)
        except ValueError:
            pass

    user_map = {
        u.id: u.name
        for u in db.query(User).filter(User.shop_id == current_user.shop_id).all()
    }
    rows = query.order_by(Payment.created_at.desc()).all()
    return [
        PaymentOut(
            id=p.id,
            shop_id=p.shop_id,
            customer_id=p.customer_id,
            customer_name=cname,
            transaction_id=p.transaction_id,
            user_id=p.user_id,
            recorded_by_name=user_map.get(p.user_id) if p.user_id else None,
            amount=p.amount,
            payment_method=p.payment_method,
            notes=p.notes,
            created_at=p.created_at,
        )
        for p, cname in rows
    ]


@router.post("/api/payments", response_model=PaymentOut, status_code=status.HTTP_201_CREATED)
def record_payment(
    payload: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = (
        db.query(Customer)
        .filter(
            Customer.id == payload.customer_id,
            Customer.shop_id == current_user.shop_id,
        )
        .first()
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    amount = payload.amount.quantize(Decimal("0.01"))
    if payload.transaction_id is not None:
        tx = (
            db.query(Transaction)
            .filter(
                Transaction.id == payload.transaction_id,
                Transaction.shop_id == current_user.shop_id,
                Transaction.customer_id == customer.id,
            )
            .first()
        )
        if not tx:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Transaction not found for this customer",
            )
        tx.amount_paid = (tx.amount_paid + amount).quantize(Decimal("0.01"))
        tx.amount_due = max(Decimal("0.00"), (tx.total_amount - tx.amount_paid).quantize(Decimal("0.01")))
        tx.payment_status = "paid" if tx.amount_due == Decimal("0.00") else "partial"

    customer.total_paid = (customer.total_paid + amount).quantize(Decimal("0.01"))
    customer.outstanding_balance = max(
        Decimal("0.00"), (customer.outstanding_balance - amount).quantize(Decimal("0.01"))
    )

    payment = Payment(
        shop_id=current_user.shop_id,
        customer_id=customer.id,
        transaction_id=payload.transaction_id,
        user_id=current_user.id,
        amount=amount,
        payment_method=payload.payment_method or "cash",
        notes=payload.notes,
    )
    db.add(payment)
    db.flush()

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="payment_recorded",
        entity_type="payment",
        entity_id=payment.id,
        details={
            "customer_id": customer.id,
            "customer_name": customer.name,
            "amount": str(amount),
            "payment_method": payment.payment_method,
            "new_outstanding_balance": str(customer.outstanding_balance),
        },
    )

    db.commit()
    db.refresh(payment)
    return PaymentOut(
        id=payment.id,
        shop_id=payment.shop_id,
        customer_id=payment.customer_id,
        customer_name=customer.name,
        transaction_id=payment.transaction_id,
        user_id=payment.user_id,
        recorded_by_name=current_user.name,
        amount=payment.amount,
        payment_method=payment.payment_method,
        notes=payment.notes,
        created_at=payment.created_at,
    )


@router.get("/api/udhaar/summary")
def udhaar_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customers = (
        db.query(Customer)
        .filter(
            Customer.shop_id == current_user.shop_id,
            Customer.outstanding_balance > Decimal("0.00"),
        )
        .order_by(Customer.outstanding_balance.desc())
        .all()
    )
    total_outstanding = sum((c.outstanding_balance for c in customers), Decimal("0.00"))
    return {
        "total_outstanding": float(total_outstanding),
        "customers_with_udhaar": len(customers),
        "customers": [CustomerOut.model_validate(c) for c in customers],
    }

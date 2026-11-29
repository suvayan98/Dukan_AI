from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_manager_or_owner
from app.database import get_db
from app.models import Customer, Payment, Transaction, User
from app.schemas import (
    CustomerCreate,
    CustomerDetailOut,
    CustomerOut,
    CustomerUpdate,
    PaymentOut,
    TransactionOut,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("", response_model=List[CustomerOut])
def list_customers(
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Customer).filter(Customer.shop_id == current_user.shop_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(Customer.name.ilike(term), Customer.phone.ilike(term)))
    return query.order_by(Customer.name.asc()).all()


@router.post("", response_model=CustomerOut, status_code=status.HTTP_201_CREATED)
def create_customer(
    payload: CustomerCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = Customer(
        shop_id=current_user.shop_id,
        name=payload.name.strip(),
        phone=payload.phone,
        address=payload.address,
        notes=payload.notes,
        total_purchases=Decimal("0.00"),
        total_paid=Decimal("0.00"),
        outstanding_balance=Decimal("0.00"),
    )
    db.add(customer)
    db.flush()
    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="customer_created",
        entity_type="customer",
        entity_id=customer.id,
        details={"name": customer.name, "phone": customer.phone},
    )
    db.commit()
    db.refresh(customer)
    return customer


@router.get("/{customer_id}", response_model=CustomerDetailOut)
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = (
        db.query(Customer)
        .filter(Customer.id == customer_id, Customer.shop_id == current_user.shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    transactions = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(
            Transaction.shop_id == current_user.shop_id,
            Transaction.customer_id == customer.id,
        )
        .order_by(Transaction.created_at.desc())
        .all()
    )
    payments = (
        db.query(Payment)
        .filter(
            Payment.shop_id == current_user.shop_id,
            Payment.customer_id == customer.id,
        )
        .order_by(Payment.created_at.desc())
        .all()
    )
    user_map = {
        u.id: u.name
        for u in db.query(User).filter(User.shop_id == current_user.shop_id).all()
    }
    payment_outs = [
        PaymentOut(
            id=p.id,
            shop_id=p.shop_id,
            customer_id=p.customer_id,
            customer_name=customer.name,
            transaction_id=p.transaction_id,
            user_id=p.user_id,
            recorded_by_name=user_map.get(p.user_id) if p.user_id else None,
            amount=p.amount,
            payment_method=p.payment_method,
            notes=p.notes,
            created_at=p.created_at,
        )
        for p in payments
    ]
    tx_outs = []
    for tx in transactions:
        out = TransactionOut.model_validate(tx)
        out.recorded_by_name = user_map.get(tx.user_id) if tx.user_id else None
        tx_outs.append(out)

    return CustomerDetailOut(
        id=customer.id,
        shop_id=customer.shop_id,
        name=customer.name,
        phone=customer.phone,
        address=customer.address,
        notes=customer.notes,
        total_purchases=customer.total_purchases,
        total_paid=customer.total_paid,
        outstanding_balance=customer.outstanding_balance,
        loyalty_points=customer.loyalty_points,
        purchase_count=customer.purchase_count,
        created_at=customer.created_at,
        updated_at=customer.updated_at,
        transactions=tx_outs,
        payments=payment_outs,
    )


@router.put("/{customer_id}", response_model=CustomerOut)
def update_customer(
    customer_id: int,
    payload: CustomerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    customer = (
        db.query(Customer)
        .filter(Customer.id == customer_id, Customer.shop_id == current_user.shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if key == "name" and val is not None:
            val = val.strip()
        setattr(customer, key, val)

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="customer_updated",
        entity_type="customer",
        entity_id=customer.id,
        details=updates,
    )
    db.commit()
    db.refresh(customer)
    return customer


@router.delete("/{customer_id}", status_code=status.HTTP_200_OK)
def delete_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_owner),
):
    customer = (
        db.query(Customer)
        .filter(Customer.id == customer_id, Customer.shop_id == current_user.shop_id)
        .first()
    )
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="customer_deleted",
        entity_type="customer",
        entity_id=customer.id,
        details={"name": customer.name},
    )
    db.delete(customer)
    db.commit()
    return {"message": "Customer deleted", "id": customer_id}

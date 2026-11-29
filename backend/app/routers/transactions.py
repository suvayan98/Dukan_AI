from datetime import datetime, time, timezone
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_manager_or_owner
from app.database import get_db
from app.models import (
    Customer,
    Payment,
    Product,
    StockMovement,
    Transaction,
    TransactionItem,
    User,
    VoiceRecord,
    utcnow,
)
from app.schemas import TransactionCreate, TransactionOut, TransactionUpdate
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


def _compute_payment_fields(
    total_amount: Decimal,
    amount_paid: Decimal,
    explicit_status: Optional[str],
) -> tuple[Decimal, Decimal, str]:
    paid = max(Decimal("0.00"), amount_paid).quantize(Decimal("0.01"))
    if paid > total_amount:
        paid = total_amount
    due = max(Decimal("0.00"), (total_amount - paid).quantize(Decimal("0.01")))
    if explicit_status in ("paid", "unpaid", "partial"):
        pstatus = explicit_status
        if pstatus == "paid" and due > Decimal("0.00") and paid == Decimal("0.00"):
            paid = total_amount
            due = Decimal("0.00")
        elif pstatus == "unpaid" and paid == Decimal("0.00"):
            due = total_amount
    else:
        if due == Decimal("0.00") and total_amount > Decimal("0.00"):
            pstatus = "paid"
        elif paid == Decimal("0.00"):
            pstatus = "unpaid"
        else:
            pstatus = "partial"
    return paid, due, pstatus


@router.get("", response_model=List[TransactionOut])
def list_transactions(
    search: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.shop_id == current_user.shop_id)
    )
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(Transaction.customer_name.ilike(term), Transaction.notes.ilike(term))
        )
    if status_filter and status_filter.strip():
        s = status_filter.strip().lower()
        if s == "reversed":
            query = query.filter(Transaction.status == "reversed")
        elif s in ("paid", "unpaid", "partial"):
            query = query.filter(
                Transaction.status != "reversed",
                Transaction.payment_status == s,
            )
    if date_from:
        try:
            dt_from = datetime.combine(
                datetime.fromisoformat(date_from[:10]).date(), time.min, tzinfo=timezone.utc
            )
            query = query.filter(Transaction.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.combine(
                datetime.fromisoformat(date_to[:10]).date(), time.max, tzinfo=timezone.utc
            )
            query = query.filter(Transaction.created_at <= dt_to)
        except ValueError:
            pass

    txs = query.order_by(Transaction.created_at.desc()).all()
    user_map = {
        u.id: u.name
        for u in db.query(User).filter(User.shop_id == current_user.shop_id).all()
    }
    results = []
    for tx in txs:
        out = TransactionOut.model_validate(tx)
        out.recorded_by_name = user_map.get(tx.user_id) if tx.user_id else None
        results.append(out)
    return results


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.idempotency_key:
        existing = (
            db.query(Transaction)
            .options(joinedload(Transaction.items))
            .filter(
                Transaction.shop_id == current_user.shop_id,
                Transaction.idempotency_key == payload.idempotency_key,
            )
            .first()
        )
        if existing:
            return existing

    # Resolve or auto-create customer
    customer: Optional[Customer] = None
    if payload.customer_id is not None:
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
    else:
        cname = payload.customer_name.strip()
        customer = (
            db.query(Customer)
            .filter(
                Customer.shop_id == current_user.shop_id,
                Customer.name.ilike(cname),
            )
            .first()
        )
        if not customer:
            customer = Customer(
                shop_id=current_user.shop_id,
                name=cname,
                total_purchases=Decimal("0.00"),
                total_paid=Decimal("0.00"),
                outstanding_balance=Decimal("0.00"),
            )
            db.add(customer)
            db.flush()

    computed_items = []
    items_sum = Decimal("0.00")
    for item in payload.items:
        prod_id = item.product_id
        if prod_id is not None:
            prod = (
                db.query(Product)
                .filter(Product.id == prod_id, Product.shop_id == current_user.shop_id)
                .first()
            )
            if not prod:
                prod_id = None
        sub = (
            item.subtotal.quantize(Decimal("0.01"))
            if item.subtotal is not None
            else (item.quantity * item.unit_price).quantize(Decimal("0.01"))
        )
        items_sum += sub
        computed_items.append((prod_id, item, sub))

    total_amount = (
        payload.total.quantize(Decimal("0.01"))
        if payload.total is not None
        else items_sum.quantize(Decimal("0.01"))
    )
    paid, due, pstatus = _compute_payment_fields(
        total_amount, payload.amount_paid, payload.payment_status
    )

    tx = Transaction(
        shop_id=current_user.shop_id,
        customer_id=customer.id,
        customer_name=customer.name,
        user_id=current_user.id,
        voice_record_id=payload.voice_record_id,
        idempotency_key=payload.idempotency_key,
        total_amount=total_amount,
        amount_paid=paid,
        amount_due=due,
        payment_status=pstatus,
        status="completed",
        notes=payload.notes,
    )
    db.add(tx)
    db.flush()

    for prod_id, item, sub in computed_items:
        db.add(
            TransactionItem(
                shop_id=current_user.shop_id,
                transaction_id=tx.id,
                product_id=prod_id,
                product_name=item.product_name.strip(),
                quantity=item.quantity,
                unit=item.unit,
                unit_price=item.unit_price.quantize(Decimal("0.01")),
                subtotal=sub,
            )
        )
        if prod_id is not None:
            prod = (
                db.query(Product)
                .filter(Product.id == prod_id, Product.shop_id == current_user.shop_id)
                .first()
            )
            if prod and prod.stock_quantity is not None:
                qty_dec = Decimal(str(item.quantity)).quantize(Decimal("0.01"))
                prod.stock_quantity = max(Decimal("0.00"), prod.stock_quantity - qty_dec)
                db.add(
                    StockMovement(
                        shop_id=current_user.shop_id,
                        product_id=prod.id,
                        user_id=current_user.id,
                        movement_type="sale",
                        quantity=qty_dec,
                        reference_transaction_id=tx.id,
                        notes=f"Sale in transaction #{tx.id}",
                    )
                )

    # Atomic customer balance & loyalty update
    customer.total_purchases = (customer.total_purchases + total_amount).quantize(Decimal("0.01"))
    customer.total_paid = (customer.total_paid + paid).quantize(Decimal("0.01"))
    customer.outstanding_balance = (customer.outstanding_balance + due).quantize(Decimal("0.01"))
    customer.purchase_count += 1
    customer.loyalty_points += int(total_amount // Decimal("100"))

    if paid > Decimal("0.00"):
        db.add(
            Payment(
                shop_id=current_user.shop_id,
                customer_id=customer.id,
                transaction_id=tx.id,
                user_id=current_user.id,
                amount=paid,
                payment_method=payload.payment_method or "cash",
                notes=payload.notes or f"Payment for transaction #{tx.id}",
            )
        )

    if payload.voice_record_id:
        vr = (
            db.query(VoiceRecord)
            .filter(
                VoiceRecord.id == payload.voice_record_id,
                VoiceRecord.shop_id == current_user.shop_id,
            )
            .first()
        )
        if vr:
            vr.status = "confirmed"

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="transaction_created",
        entity_type="transaction",
        entity_id=tx.id,
        details={
            "customer_id": customer.id,
            "customer_name": customer.name,
            "total_amount": str(total_amount),
            "amount_paid": str(paid),
            "amount_due": str(due),
            "payment_status": pstatus,
        },
    )

    db.commit()
    created = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.id == tx.id)
        .first()
    )
    out = TransactionOut.model_validate(created)
    out.recorded_by_name = current_user.name
    return out


@router.get("/{transaction_id}", response_model=TransactionOut)
def get_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(
            Transaction.id == transaction_id,
            Transaction.shop_id == current_user.shop_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    return tx


@router.put("/{transaction_id}", response_model=TransactionOut)
def update_transaction(
    transaction_id: int,
    payload: TransactionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(
            Transaction.id == transaction_id,
            Transaction.shop_id == current_user.shop_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    if tx.status == "reversed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot edit a reversed transaction",
        )

    old_total = tx.total_amount
    old_paid = tx.amount_paid
    old_due = tx.amount_due

    if payload.customer_name is not None:
        tx.customer_name = payload.customer_name.strip()
    if payload.notes is not None:
        tx.notes = payload.notes

    new_total = old_total
    if payload.items is not None:
        db.query(TransactionItem).filter(
            TransactionItem.transaction_id == tx.id,
            TransactionItem.shop_id == current_user.shop_id,
        ).delete()
        items_sum = Decimal("0.00")
        for item in payload.items:
            sub = (
                item.subtotal.quantize(Decimal("0.01"))
                if item.subtotal is not None
                else (item.quantity * item.unit_price).quantize(Decimal("0.01"))
            )
            items_sum += sub
            db.add(
                TransactionItem(
                    shop_id=current_user.shop_id,
                    transaction_id=tx.id,
                    product_id=item.product_id,
                    product_name=item.product_name.strip(),
                    quantity=item.quantity,
                    unit=item.unit,
                    unit_price=item.unit_price.quantize(Decimal("0.01")),
                    subtotal=sub,
                )
            )
        new_total = items_sum

    if payload.total is not None:
        new_total = payload.total.quantize(Decimal("0.01"))

    target_paid = payload.amount_paid if payload.amount_paid is not None else old_paid
    paid, due, pstatus = _compute_payment_fields(new_total, target_paid, payload.payment_status)

    tx.total_amount = new_total
    tx.amount_paid = paid
    tx.amount_due = due
    tx.payment_status = pstatus

    if tx.customer_id:
        customer = (
            db.query(Customer)
            .filter(Customer.id == tx.customer_id, Customer.shop_id == current_user.shop_id)
            .first()
        )
        if customer:
            customer.total_purchases = max(
                Decimal("0.00"), customer.total_purchases - old_total + new_total
            )
            customer.total_paid = max(
                Decimal("0.00"), customer.total_paid - old_paid + paid
            )
            customer.outstanding_balance = max(
                Decimal("0.00"), customer.outstanding_balance - old_due + due
            )

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="transaction_updated",
        entity_type="transaction",
        entity_id=tx.id,
        details={
            "old_total": str(old_total),
            "new_total": str(new_total),
            "old_paid": str(old_paid),
            "new_paid": str(paid),
            "old_due": str(old_due),
            "new_due": str(due),
        },
    )

    db.commit()
    created = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.id == tx.id)
        .first()
    )
    out = TransactionOut.model_validate(created)
    out.recorded_by_name = current_user.name
    return out


@router.post("/{transaction_id}/reverse", response_model=TransactionOut)
def reverse_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_owner),
):
    tx = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(
            Transaction.id == transaction_id,
            Transaction.shop_id == current_user.shop_id,
        )
        .first()
    )
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    if tx.status == "reversed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Transaction is already reversed",
        )

    if tx.customer_id:
        customer = (
            db.query(Customer)
            .filter(Customer.id == tx.customer_id, Customer.shop_id == current_user.shop_id)
            .first()
        )
        if customer:
            customer.total_purchases = max(
                Decimal("0.00"), customer.total_purchases - tx.total_amount
            )
            customer.total_paid = max(
                Decimal("0.00"), customer.total_paid - tx.amount_paid
            )
            customer.outstanding_balance = max(
                Decimal("0.00"), customer.outstanding_balance - tx.amount_due
            )
            customer.purchase_count = max(0, customer.purchase_count - 1)
            customer.loyalty_points = max(
                0, customer.loyalty_points - int(tx.total_amount // Decimal("100"))
            )

    # Restore product stock on reversal
    for item in tx.items:
        if item.product_id is not None:
            prod = (
                db.query(Product)
                .filter(Product.id == item.product_id, Product.shop_id == current_user.shop_id)
                .first()
            )
            if prod and prod.stock_quantity is not None:
                qty_dec = Decimal(str(item.quantity)).quantize(Decimal("0.01"))
                prod.stock_quantity = (prod.stock_quantity + qty_dec).quantize(Decimal("0.01"))
                db.add(
                    StockMovement(
                        shop_id=current_user.shop_id,
                        product_id=prod.id,
                        user_id=current_user.id,
                        movement_type="reversal",
                        quantity=qty_dec,
                        reference_transaction_id=tx.id,
                        notes=f"Reversal of transaction #{tx.id}",
                    )
                )

    tx.status = "reversed"
    tx.payment_status = "reversed"
    tx.reversed_at = utcnow()

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="transaction_reversed",
        entity_type="transaction",
        entity_id=tx.id,
        details={
            "total_amount": str(tx.total_amount),
            "amount_paid": str(tx.amount_paid),
            "amount_due": str(tx.amount_due),
        },
    )

    db.commit()
    db.refresh(tx)
    return tx

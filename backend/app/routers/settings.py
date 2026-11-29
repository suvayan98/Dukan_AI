from decimal import Decimal
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user, require_manager_or_owner
from app.config import get_settings
from app.database import get_db
from app.models import AuditLog, Customer, Payment, Product, Shop, Transaction, User
from app.schemas import AuditLogOut, RestorePayload, ShopOut, ShopUpdate
from app.services.audit_service import write_audit_log

router = APIRouter(tags=["settings"])


@router.get("/api/settings/shop", response_model=ShopOut)
def get_shop_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = db.query(Shop).filter(Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found")
    settings = get_settings()
    return ShopOut(
        id=shop.id,
        name=shop.name,
        phone=shop.phone,
        address=shop.address,
        gst_number=shop.gst_number,
        currency=shop.currency,
        language=shop.language,
        openai_configured=settings.openai_configured,
        created_at=shop.created_at,
        updated_at=shop.updated_at,
    )


@router.put("/api/settings/shop", response_model=ShopOut)
def update_shop_settings(
    payload: ShopUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop = db.query(Shop).filter(Shop.id == current_user.shop_id).first()
    if not shop:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shop not found")

    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if key == "name" and val is not None:
            val = val.strip()
        setattr(shop, key, val)

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="shop_settings_updated",
        entity_type="shop",
        entity_id=shop.id,
        details=updates,
    )
    db.commit()
    db.refresh(shop)

    settings = get_settings()
    return ShopOut(
        id=shop.id,
        name=shop.name,
        phone=shop.phone,
        address=shop.address,
        gst_number=shop.gst_number,
        currency=shop.currency,
        language=shop.language,
        openai_configured=settings.openai_configured,
        created_at=shop.created_at,
        updated_at=shop.updated_at,
    )


@router.get("/api/settings/backup")
def backup_shop_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    shop_id = current_user.shop_id
    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    customers = db.query(Customer).filter(Customer.shop_id == shop_id).all()
    products = db.query(Product).filter(Product.shop_id == shop_id).all()
    txs = (
        db.query(Transaction)
        .options(joinedload(Transaction.items))
        .filter(Transaction.shop_id == shop_id)
        .all()
    )
    payments = db.query(Payment).filter(Payment.shop_id == shop_id).all()

    return {
        "version": "1.0",
        "shop": {
            "name": shop.name,
            "phone": shop.phone,
            "address": shop.address,
            "gst_number": shop.gst_number,
            "currency": shop.currency,
            "language": shop.language,
        },
        "customers": [
            {
                "name": c.name,
                "phone": c.phone,
                "address": c.address,
                "notes": c.notes,
                "total_purchases": float(c.total_purchases),
                "total_paid": float(c.total_paid),
                "outstanding_balance": float(c.outstanding_balance),
            }
            for c in customers
        ],
        "products": [
            {
                "name": p.name,
                "aliases": p.aliases,
                "category": p.category,
                "unit": p.unit,
                "price": float(p.price),
                "stock_quantity": float(p.stock_quantity) if p.stock_quantity is not None else None,
            }
            for p in products
        ],
        "transactions": [
            {
                "customer_name": tx.customer_name,
                "total_amount": float(tx.total_amount),
                "amount_paid": float(tx.amount_paid),
                "amount_due": float(tx.amount_due),
                "payment_status": tx.payment_status,
                "status": tx.status,
                "notes": tx.notes,
                "created_at": tx.created_at.isoformat(),
                "items": [
                    {
                        "product_name": i.product_name,
                        "quantity": float(i.quantity),
                        "unit": i.unit,
                        "unit_price": float(i.unit_price),
                        "subtotal": float(i.subtotal),
                    }
                    for i in tx.items
                ],
            }
            for tx in txs
        ],
        "payments": [
            {
                "customer_id": p.customer_id,
                "amount": float(p.amount),
                "payment_method": p.payment_method,
                "notes": p.notes,
                "created_at": p.created_at.isoformat(),
            }
            for p in payments
        ],
    }


@router.post("/api/settings/restore")
def restore_shop_data(
    payload: RestorePayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_owner),
):
    shop_id = current_user.shop_id
    restored_customers = 0
    restored_products = 0

    for c_data in payload.customers:
        name = (c_data.get("name") or "").strip()
        if not name:
            continue
        existing = (
            db.query(Customer)
            .filter(Customer.shop_id == shop_id, Customer.name.ilike(name))
            .first()
        )
        if not existing:
            db.add(
                Customer(
                    shop_id=shop_id,
                    name=name,
                    phone=c_data.get("phone"),
                    address=c_data.get("address"),
                    notes=c_data.get("notes"),
                    total_purchases=Decimal(str(c_data.get("total_purchases", 0))),
                    total_paid=Decimal(str(c_data.get("total_paid", 0))),
                    outstanding_balance=Decimal(str(c_data.get("outstanding_balance", 0))),
                )
            )
            restored_customers += 1

    for p_data in payload.products:
        name = (p_data.get("name") or "").strip()
        if not name:
            continue
        existing = (
            db.query(Product)
            .filter(Product.shop_id == shop_id, Product.name.ilike(name))
            .first()
        )
        if not existing:
            db.add(
                Product(
                    shop_id=shop_id,
                    name=name,
                    aliases=p_data.get("aliases"),
                    category=p_data.get("category"),
                    unit=p_data.get("unit", "kg"),
                    price=Decimal(str(p_data.get("price", 0))),
                    stock_quantity=(
                        Decimal(str(p_data["stock_quantity"]))
                        if p_data.get("stock_quantity") is not None
                        else None
                    ),
                )
            )
            restored_products += 1

    write_audit_log(
        db,
        shop_id=shop_id,
        user_id=current_user.id,
        action="shop_data_restored",
        entity_type="shop",
        entity_id=shop_id,
        details={
            "restored_customers": restored_customers,
            "restored_products": restored_products,
        },
    )
    db.commit()
    return {
        "message": "Restore completed",
        "restored_customers": restored_customers,
        "restored_products": restored_products,
    }


@router.get("/api/audit-logs", response_model=List[AuditLogOut])
def list_audit_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(AuditLog)
        .filter(AuditLog.shop_id == current_user.shop_id)
        .order_by(AuditLog.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )

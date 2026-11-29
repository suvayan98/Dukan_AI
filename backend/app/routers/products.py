from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_manager_or_owner
from app.database import get_db
from app.models import Product, StockMovement, User
from app.schemas import (
    ProductCreate,
    ProductOut,
    ProductUpdate,
    StockAdjustRequest,
    StockMovementOut,
)
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/api/products", tags=["products"])


@router.get("", response_model=List[ProductOut])
def list_products(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Product).filter(Product.shop_id == current_user.shop_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Product.name.ilike(term),
                Product.aliases.ilike(term),
                Product.category.ilike(term),
            )
        )
    if category and category.strip():
        query = query.filter(Product.category == category.strip())
    return query.order_by(Product.name.asc()).all()


@router.get("/low-stock", response_model=List[ProductOut])
def list_low_stock_products(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Product)
        .filter(
            Product.shop_id == current_user.shop_id,
            Product.is_active.is_(True),
            Product.stock_quantity.isnot(None),
            Product.stock_quantity <= Product.low_stock_threshold,
        )
        .order_by(Product.stock_quantity.asc())
        .all()
    )


@router.get("/stock-movements", response_model=List[StockMovementOut])
def list_stock_movements(
    product_id: Optional[int] = Query(default=None),
    limit: int = Query(default=50, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(StockMovement, Product.name.label("product_name"))
        .join(Product, StockMovement.product_id == Product.id)
        .filter(StockMovement.shop_id == current_user.shop_id)
    )
    if product_id is not None:
        query = query.filter(StockMovement.product_id == product_id)
    rows = query.order_by(StockMovement.created_at.desc()).limit(limit).all()
    return [
        StockMovementOut(
            id=m.id,
            shop_id=m.shop_id,
            product_id=m.product_id,
            product_name=pname,
            user_id=m.user_id,
            movement_type=m.movement_type,
            quantity=m.quantity,
            unit_cost=m.unit_cost,
            notes=m.notes,
            reference_transaction_id=m.reference_transaction_id,
            created_at=m.created_at,
        )
        for m, pname in rows
    ]


@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    product = Product(
        shop_id=current_user.shop_id,
        name=payload.name.strip(),
        aliases=payload.aliases,
        category=payload.category,
        unit=payload.unit,
        price=payload.price,
        cost_price=payload.cost_price,
        stock_quantity=payload.stock_quantity,
        low_stock_threshold=payload.low_stock_threshold,
        is_active=True,
    )
    db.add(product)
    db.flush()

    if payload.stock_quantity is not None and payload.stock_quantity > Decimal("0.00"):
        db.add(
            StockMovement(
                shop_id=current_user.shop_id,
                product_id=product.id,
                user_id=current_user.id,
                movement_type="in",
                quantity=payload.stock_quantity,
                unit_cost=payload.cost_price,
                notes="Initial stock",
            )
        )

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="product_created",
        entity_type="product",
        entity_id=product.id,
        details={"name": product.name, "unit": product.unit, "price": str(product.price)},
    )
    db.commit()
    db.refresh(product)
    return product


@router.post("/{product_id}/stock", response_model=ProductOut)
def adjust_product_stock(
    product_id: int,
    payload: StockAdjustRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    product = (
        db.query(Product)
        .filter(Product.id == product_id, Product.shop_id == current_user.shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    current_stock = product.stock_quantity if product.stock_quantity is not None else Decimal("0.00")
    qty = payload.quantity.quantize(Decimal("0.01"))

    if payload.movement_type == "in":
        new_stock = current_stock + qty
    elif payload.movement_type == "out":
        new_stock = max(Decimal("0.00"), current_stock - qty)
    else:  # adjustment sets absolute stock quantity
        new_stock = qty

    product.stock_quantity = new_stock
    if payload.unit_cost is not None:
        product.cost_price = payload.unit_cost

    db.add(
        StockMovement(
            shop_id=current_user.shop_id,
            product_id=product.id,
            user_id=current_user.id,
            movement_type=payload.movement_type,
            quantity=qty,
            unit_cost=payload.unit_cost,
            notes=payload.notes,
        )
    )
    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="stock_adjusted",
        entity_type="product",
        entity_id=product.id,
        details={
            "movement_type": payload.movement_type,
            "quantity": str(qty),
            "new_stock_quantity": str(new_stock),
        },
    )
    db.commit()
    db.refresh(product)
    return product


@router.put("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    product = (
        db.query(Product)
        .filter(Product.id == product_id, Product.shop_id == current_user.shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if key == "name" and val is not None:
            val = val.strip()
        setattr(product, key, val)

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="product_updated",
        entity_type="product",
        entity_id=product.id,
        details={k: str(v) for k, v in updates.items()},
    )
    db.commit()
    db.refresh(product)
    return product


@router.delete("/{product_id}", status_code=status.HTTP_200_OK)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_owner),
):
    product = (
        db.query(Product)
        .filter(Product.id == product_id, Product.shop_id == current_user.shop_id)
        .first()
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="product_deleted",
        entity_type="product",
        entity_id=product.id,
        details={"name": product.name},
    )
    db.delete(product)
    db.commit()
    return {"message": "Product deleted", "id": product_id}

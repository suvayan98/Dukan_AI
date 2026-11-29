from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import (
    effective_role,
    get_current_user,
    hash_password,
    require_manager_or_owner,
    require_owner,
)
from app.database import get_db
from app.models import User
from app.schemas import EmployeeCreate, EmployeeOut, EmployeeUpdate
from app.services.audit_service import write_audit_log

router = APIRouter(prefix="/api/employees", tags=["employees"])


def _to_employee_out(u: User) -> EmployeeOut:
    return EmployeeOut(
        id=u.id,
        shop_id=u.shop_id,
        name=u.name,
        email=u.email,
        role=effective_role(u),
        is_active=u.is_active,
        created_at=u.created_at,
    )


@router.get("", response_model=List[EmployeeOut])
def list_employees(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_owner),
):
    users = (
        db.query(User)
        .filter(User.shop_id == current_user.shop_id)
        .order_by(User.created_at.asc())
        .all()
    )
    return [_to_employee_out(u) for u in users]


@router.post("", response_model=EmployeeOut, status_code=status.HTTP_201_CREATED)
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_manager_or_owner),
):
    role = "cashier" if payload.role == "staff" else payload.role
    if role == "owner" and effective_role(current_user) != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only owner can create another owner",
        )
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email is already registered",
        )

    user = User(
        shop_id=current_user.shop_id,
        name=payload.name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role=role,
        is_active=True,
    )
    db.add(user)
    db.flush()

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="employee_created",
        entity_type="user",
        entity_id=user.id,
        details={"email": user.email, "role": role},
    )
    db.commit()
    db.refresh(user)
    return _to_employee_out(user)


@router.patch("/{employee_id}", response_model=EmployeeOut)
def update_employee(
    employee_id: int,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_owner),
):
    emp = (
        db.query(User)
        .filter(User.id == employee_id, User.shop_id == current_user.shop_id)
        .first()
    )
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")

    updates = payload.model_dump(exclude_unset=True)
    if "role" in updates and updates["role"] is not None:
        updates["role"] = "cashier" if updates["role"] == "staff" else updates["role"]
    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()

    for k, v in updates.items():
        setattr(emp, k, v)

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="employee_updated",
        entity_type="user",
        entity_id=emp.id,
        details=updates,
    )
    db.commit()
    db.refresh(emp)
    return _to_employee_out(emp)


@router.delete("/{employee_id}", status_code=status.HTTP_200_OK)
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_owner),
):
    if employee_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete your own account",
        )
    emp = (
        db.query(User)
        .filter(User.id == employee_id, User.shop_id == current_user.shop_id)
        .first()
    )
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employee not found")

    write_audit_log(
        db,
        shop_id=current_user.shop_id,
        user_id=current_user.id,
        action="employee_deleted",
        entity_type="user",
        entity_id=emp.id,
        details={"email": emp.email},
    )
    db.delete(emp)
    db.commit()
    return {"message": "Employee deleted", "id": employee_id}

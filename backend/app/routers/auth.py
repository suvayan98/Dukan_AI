from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models import Shop, User
from app.schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut
from app.services.audit_service import write_audit_log
from seed import seed_demo_data

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _build_user_out(user: User, shop: Shop) -> UserOut:
    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        role=user.role,
        shop_id=user.shop_id,
        shop_name=shop.name,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email is already registered",
        )

    shop = Shop(name=payload.shop_name.strip(), phone=payload.phone)
    db.add(shop)
    db.flush()

    user = User(
        shop_id=shop.id,
        name=payload.name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role="owner",
        is_active=True,
    )
    db.add(user)
    db.flush()

    write_audit_log(
        db,
        shop_id=shop.id,
        user_id=user.id,
        action="user_registered",
        entity_type="user",
        entity_id=user.id,
        details={"email": user.email, "shop_name": shop.name},
    )
    db.commit()
    db.refresh(user)
    db.refresh(shop)

    token = create_access_token({"sub": str(user.id), "shop_id": shop.id, "role": user.role})
    return AuthResponse(access_token=token, user=_build_user_out(user, shop))


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled",
        )
    shop = db.query(Shop).filter(Shop.id == user.shop_id).first()
    token = create_access_token({"sub": str(user.id), "shop_id": user.shop_id, "role": user.role})
    return AuthResponse(access_token=token, user=_build_user_out(user, shop))


@router.post("/demo-login", response_model=AuthResponse)
def demo_login(db: Session = Depends(get_db)):
    user = seed_demo_data(db)
    shop = db.query(Shop).filter(Shop.id == user.shop_id).first()
    token = create_access_token({"sub": str(user.id), "shop_id": user.shop_id, "role": user.role})
    return AuthResponse(access_token=token, user=_build_user_out(user, shop))


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    shop = db.query(Shop).filter(Shop.id == current_user.shop_id).first()
    return _build_user_out(current_user, shop)

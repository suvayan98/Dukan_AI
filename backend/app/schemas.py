from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any, Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, PlainSerializer

Money = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float)]
Qty = Annotated[Decimal, PlainSerializer(lambda v: float(v), return_type=float)]

ALLOWED_UNITS = ("kg", "gram", "litre", "ml", "piece", "packet", "dozen")
ALLOWED_PAYMENT_STATUSES = ("paid", "unpaid", "partial", "reversed")


# ---- Auth ----
class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    shop_name: str = Field(..., min_length=1, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=32)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: str
    shop_id: int
    shop_name: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---- Customers ----
class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=32)
    address: Optional[str] = None
    notes: Optional[str] = None


class CustomerUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=32)
    address: Optional[str] = None
    notes: Optional[str] = None


class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None
    total_purchases: Money
    total_paid: Money
    outstanding_balance: Money
    loyalty_points: int = 0
    purchase_count: int = 0
    created_at: datetime
    updated_at: datetime


# ---- Products ----
class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    aliases: Optional[str] = None
    category: Optional[str] = Field(default=None, max_length=100)
    unit: Literal["kg", "gram", "litre", "ml", "piece", "packet", "dozen"] = "kg"
    price: Decimal = Field(..., ge=0)
    cost_price: Optional[Decimal] = Field(default=None, ge=0)
    stock_quantity: Optional[Decimal] = Field(default=None, ge=0)
    low_stock_threshold: Decimal = Field(default=Decimal("5.00"), ge=0)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    aliases: Optional[str] = None
    category: Optional[str] = Field(default=None, max_length=100)
    unit: Optional[Literal["kg", "gram", "litre", "ml", "piece", "packet", "dozen"]] = None
    price: Optional[Decimal] = Field(default=None, ge=0)
    cost_price: Optional[Decimal] = Field(default=None, ge=0)
    stock_quantity: Optional[Decimal] = Field(default=None, ge=0)
    low_stock_threshold: Optional[Decimal] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    name: str
    aliases: Optional[str] = None
    category: Optional[str] = None
    unit: str
    price: Money
    cost_price: Optional[Money] = None
    stock_quantity: Optional[Money] = None
    low_stock_threshold: Money = Decimal("5.00")
    is_active: bool
    created_at: datetime
    updated_at: datetime


class StockAdjustRequest(BaseModel):
    movement_type: Literal["in", "out", "adjustment"]
    quantity: Decimal = Field(..., gt=0)
    unit_cost: Optional[Decimal] = Field(default=None, ge=0)
    notes: Optional[str] = None


class StockMovementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    product_id: int
    product_name: Optional[str] = None
    user_id: Optional[int] = None
    movement_type: str
    quantity: Money
    unit_cost: Optional[Money] = None
    notes: Optional[str] = None
    reference_transaction_id: Optional[int] = None
    created_at: datetime


# ---- Transactions ----
class TransactionItemIn(BaseModel):
    product_id: Optional[int] = None
    product_name: str = Field(..., min_length=1, max_length=255)
    quantity: Decimal = Field(..., gt=0)
    unit: str = Field(default="piece", max_length=32)
    unit_price: Decimal = Field(..., ge=0)
    subtotal: Optional[Decimal] = Field(default=None, ge=0)


class TransactionItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: Optional[int] = None
    product_name: str
    quantity: Qty
    unit: str
    unit_price: Money
    subtotal: Money


class TransactionCreate(BaseModel):
    idempotency_key: Optional[str] = Field(default=None, max_length=128)
    customer_id: Optional[int] = None
    customer_name: str = Field(..., min_length=1, max_length=255)
    items: List[TransactionItemIn] = Field(..., min_length=1)
    total: Optional[Decimal] = Field(default=None, ge=0)
    amount_paid: Decimal = Field(default=Decimal("0.00"), ge=0)
    payment_status: Optional[Literal["paid", "unpaid", "partial"]] = None
    payment_method: str = Field(default="cash", max_length=32)
    voice_record_id: Optional[int] = None
    notes: Optional[str] = None


class TransactionUpdate(BaseModel):
    customer_id: Optional[int] = None
    customer_name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    items: Optional[List[TransactionItemIn]] = None
    total: Optional[Decimal] = Field(default=None, ge=0)
    amount_paid: Optional[Decimal] = Field(default=None, ge=0)
    payment_status: Optional[Literal["paid", "unpaid", "partial"]] = None
    notes: Optional[str] = None


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    customer_id: Optional[int] = None
    customer_name: str
    user_id: Optional[int] = None
    recorded_by_name: Optional[str] = None
    voice_record_id: Optional[int] = None
    idempotency_key: Optional[str] = None
    total_amount: Money
    amount_paid: Money
    amount_due: Money
    payment_status: str
    status: str
    notes: Optional[str] = None
    reversed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    items: List[TransactionItemOut] = []


# ---- Payments ----
class PaymentCreate(BaseModel):
    customer_id: int
    transaction_id: Optional[int] = None
    amount: Decimal = Field(..., gt=0)
    payment_method: str = Field(default="cash", max_length=32)
    notes: Optional[str] = None


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    customer_id: int
    customer_name: Optional[str] = None
    transaction_id: Optional[int] = None
    user_id: Optional[int] = None
    recorded_by_name: Optional[str] = None
    amount: Money
    payment_method: str
    notes: Optional[str] = None
    created_at: datetime


class CustomerDetailOut(CustomerOut):
    transactions: List[TransactionOut] = []
    payments: List[PaymentOut] = []


# ---- Voice ----
class VoiceParseTextRequest(BaseModel):
    text: str = Field(..., min_length=1)
    language: Optional[str] = "hi-IN"


class ExtractedItem(BaseModel):
    product_id: Optional[int] = None
    product_name: str
    quantity: float = 1.0
    unit: str = "piece"
    unit_price: Optional[float] = None
    subtotal: Optional[float] = None


class CustomerMatchCandidate(BaseModel):
    id: int
    name: str
    phone: Optional[str] = None
    outstanding_balance: float = 0.0
    match_reason: str


class ExtractedData(BaseModel):
    customer_name: Optional[str] = None
    customer_id: Optional[int] = None
    customer_matches: List[CustomerMatchCandidate] = []
    items: List[ExtractedItem] = []
    total: float = 0.0
    amount_paid: float = 0.0
    amount_due: float = 0.0
    payment_status: str = "paid"
    needs_clarification: bool = False
    clarification_message: Optional[str] = None


class VoiceProcessResponse(BaseModel):
    demo_mode: bool
    transcription: str
    voice_record_id: int
    extracted: ExtractedData
    extracted_customers: List[ExtractedData] = []
    command_result: Optional[Dict[str, Any]] = None
    warnings: List[str] = []


class VoiceCommandRequest(BaseModel):
    text: str = Field(..., min_length=1)


class VoiceRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    language: Optional[str] = None
    transcription: str
    extracted_json: Optional[str] = None
    demo_mode: bool
    audio_filename: Optional[str] = None
    audio_deleted: bool
    status: str
    created_at: datetime


# ---- Settings & Audit ----
class ShopUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    phone: Optional[str] = Field(default=None, max_length=32)
    address: Optional[str] = None
    gst_number: Optional[str] = Field(default=None, max_length=64)
    currency: Optional[str] = Field(default=None, max_length=10)
    language: Optional[str] = Field(default=None, max_length=10)


class ShopOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: Optional[str] = None
    address: Optional[str] = None
    gst_number: Optional[str] = None
    currency: str
    language: str
    openai_configured: bool = False
    created_at: datetime
    updated_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    user_id: Optional[int] = None
    action: str
    entity_type: str
    entity_id: Optional[int] = None
    details: Optional[str] = None
    created_at: datetime


class RestorePayload(BaseModel):
    shop: Optional[Dict[str, Any]] = None
    customers: List[Dict[str, Any]] = []
    products: List[Dict[str, Any]] = []
    transactions: List[Dict[str, Any]] = []
    payments: List[Dict[str, Any]] = []


# ---- Employees ----
class EmployeeCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: Literal["owner", "manager", "cashier", "staff"] = "cashier"


class EmployeeUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    role: Optional[Literal["owner", "manager", "cashier", "staff"]] = None
    is_active: Optional[bool] = None


class EmployeeOut(BaseModel):
    id: int
    shop_id: int
    name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime


# ---- WhatsApp ----
class WhatsAppSendReceiptRequest(BaseModel):
    transaction_id: int
    phone: Optional[str] = None


class WhatsAppSendReminderRequest(BaseModel):
    customer_id: int
    phone: Optional[str] = None
    custom_message: Optional[str] = None


class WhatsAppShareBalanceRequest(BaseModel):
    customer_id: int
    phone: Optional[str] = None


class WhatsAppLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    shop_id: int
    customer_id: Optional[int] = None
    user_id: Optional[int] = None
    message_type: str
    phone: Optional[str] = None
    payload_json: Optional[str] = None
    status: str
    provider_message_id: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime

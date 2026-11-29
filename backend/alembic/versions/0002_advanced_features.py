"""Add loyalty, inventory cost/threshold, stock_movements, and whatsapp_logs

Revision ID: 0002_advanced_features
Revises: 0001_initial_schema
Create Date: 2026-11-29 06:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_advanced_features"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("customers") as batch_op:
        batch_op.add_column(sa.Column("loyalty_points", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("purchase_count", sa.Integer(), nullable=False, server_default="0"))

    with op.batch_alter_table("products") as batch_op:
        batch_op.add_column(sa.Column("cost_price", sa.Numeric(precision=12, scale=2), nullable=True))
        batch_op.add_column(
            sa.Column("low_stock_threshold", sa.Numeric(precision=12, scale=2), nullable=False, server_default="5.00")
        )

    op.create_table(
        "stock_movements",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("shop_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("movement_type", sa.String(length=32), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("unit_cost", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("reference_transaction_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reference_transaction_id"], ["transactions.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["shop_id"], ["shops.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_stock_movements_created_at"), "stock_movements", ["created_at"], unique=False)
    op.create_index(op.f("ix_stock_movements_id"), "stock_movements", ["id"], unique=False)
    op.create_index(op.f("ix_stock_movements_product_id"), "stock_movements", ["product_id"], unique=False)
    op.create_index("ix_stock_movements_shop_created", "stock_movements", ["shop_id", "created_at"], unique=False)
    op.create_index(op.f("ix_stock_movements_shop_id"), "stock_movements", ["shop_id"], unique=False)

    op.create_table(
        "whatsapp_logs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("shop_id", sa.Integer(), nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=True),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("message_type", sa.String(length=32), nullable=False),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("payload_json", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False, server_default="not_configured"),
        sa.Column("provider_message_id", sa.String(length=255), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["shop_id"], ["shops.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_whatsapp_logs_created_at"), "whatsapp_logs", ["created_at"], unique=False)
    op.create_index(op.f("ix_whatsapp_logs_customer_id"), "whatsapp_logs", ["customer_id"], unique=False)
    op.create_index(op.f("ix_whatsapp_logs_id"), "whatsapp_logs", ["id"], unique=False)
    op.create_index("ix_whatsapp_logs_shop_created", "whatsapp_logs", ["shop_id", "created_at"], unique=False)
    op.create_index(op.f("ix_whatsapp_logs_shop_id"), "whatsapp_logs", ["shop_id"], unique=False)


def downgrade() -> None:
    op.drop_table("whatsapp_logs")
    op.drop_table("stock_movements")
    with op.batch_alter_table("products") as batch_op:
        batch_op.drop_column("low_stock_threshold")
        batch_op.drop_column("cost_price")
    with op.batch_alter_table("customers") as batch_op:
        batch_op.drop_column("purchase_count")
        batch_op.drop_column("loyalty_points")

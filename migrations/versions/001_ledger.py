from alembic import op

revision = "001"
down_revision = None


def upgrade():
    op.execute("""
        CREATE TABLE customers (id uuid PRIMARY KEY);
        CREATE TABLE orders (
            id uuid PRIMARY KEY,
            customer_id uuid NOT NULL REFERENCES customers
        );
        CREATE TABLE payments (
            id uuid PRIMARY KEY,
            order_id uuid UNIQUE NOT NULL REFERENCES orders,
            currency text NOT NULL CHECK (currency = 'GBP'),
            captured bigint NOT NULL CHECK (captured > 0),
            refund_limit bigint NOT NULL CHECK (refund_limit >= 0),
            operator text NOT NULL
        );
        CREATE TABLE refunds (
            id uuid PRIMARY KEY,
            payment_id uuid NOT NULL REFERENCES payments,
            intent uuid NOT NULL,
            retry_key uuid NOT NULL,
            actor text NOT NULL,
            amount bigint NOT NULL CHECK (amount > 0),
            recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
            UNIQUE (payment_id, retry_key)
        )
    """)


def downgrade():
    op.execute("DROP TABLE refunds, payments, orders, customers")

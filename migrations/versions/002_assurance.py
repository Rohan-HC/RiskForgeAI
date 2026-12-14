from alembic import op

revision = "002"
down_revision = "001"


def upgrade():
    op.execute("""
        CREATE TABLE approvals (
            payment_id uuid PRIMARY KEY REFERENCES payments,
            intent uuid NOT NULL,
            actor text NOT NULL,
            amount bigint NOT NULL CHECK (amount > 0),
            protected boolean NOT NULL,
            revoked boolean NOT NULL DEFAULT false,
            receipt uuid UNIQUE REFERENCES refunds
        );
        CREATE TABLE experiments (
            id uuid PRIMARY KEY,
            created timestamptz NOT NULL DEFAULT now(),
            status text NOT NULL,
            metadata jsonb NOT NULL
        );
        CREATE TABLE trials (
            id uuid PRIMARY KEY,
            experiment uuid NOT NULL REFERENCES experiments,
            ordinal int NOT NULL,
            evidence jsonb NOT NULL,
            UNIQUE(experiment, ordinal)
        )
    """)


def downgrade():
    op.execute("DROP TABLE trials, experiments, approvals")


from sqlalchemy import inspect, text
from app.database import engine

try:
    columns = [
        column["name"]
        for column in inspect(engine).get_columns("users")
    ]

    with engine.begin() as connection:

        if "customer_id" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE users "
                    "ADD COLUMN customer_id INTEGER "
                    "REFERENCES customers(id)"
                )
            )
            print("customer_id sütunu eklendi.")
        else:
            print("customer_id sütunu zaten mevcut.")

        connection.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_users_customer_id_unique "
                "ON users(customer_id)"
            )
        )

    print("Veritabanı güncellemesi başarılı!")

except Exception as error:
    print("Güncelleme sırasında hata:", error)

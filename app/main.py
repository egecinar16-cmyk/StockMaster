
import os

from fastapi import FastAPI, Request, HTTPException
from fastapi.templating import Jinja2Templates
from fastapi.responses import RedirectResponse, JSONResponse
from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html
from sqlalchemy import func
from starlette.middleware.sessions import SessionMiddleware
from starlette.status import HTTP_303_SEE_OTHER

from dotenv import load_dotenv

from app.database import Base, engine, SessionLocal

from app.models.product import Product
from app.models.customer import Customer
from app.models.order import Order
from app.models.user import User

from app.routers.products import router as products_router
from app.routers.customers import router as customers_router
from app.routers.orders import router as orders_router
from app.routers.reports import router as reports_router
from app.routers.auth import router as auth_router

load_dotenv()

app = FastAPI(
    title="StockMaster",
    description="Stok ve Sipariş Yönetim Sistemi",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)

app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("SESSION_SECRET_KEY"),
    same_site="lax",
    https_only=False
)

templates = Jinja2Templates(directory="app/templates")


# API bağlantıları
app.include_router(products_router)
app.include_router(customers_router)
app.include_router(orders_router)
app.include_router(reports_router)
app.include_router(auth_router)


# Veritabanı tablolarını oluştur
Base.metadata.create_all(bind=engine)


# Mevcut veritabanına role sütununu ekle (yoksa)
from sqlalchemy import inspect, text

def ensure_role_column():
    columns = [
        column["name"]
        for column in inspect(engine).get_columns("users")
    ]

    with engine.begin() as connection:
        if "role" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE users "
                    "ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user'"
                )
            )

        # Mevcut yönetici hesabını koru
        connection.execute(
            text(
                "UPDATE users SET role = 'admin' "
                "WHERE username = 'ege'"
            )
        )


ensure_role_column()


# Giriş yapan kullanıcıyı kontrol et
def get_logged_in_user(request: Request, db):
    user_id = request.session.get("user_id")

    if not user_id:
        return None

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user:
        request.session.clear()
        return None

    return user


# Yönetici kontrolü
def require_admin_page(request: Request):
    db = SessionLocal()

    try:
        user = get_logged_in_user(request, db)

        if not user:
            return None, RedirectResponse(
                url="/login",
                status_code=HTTP_303_SEE_OTHER
            )

        if user.role != "admin":
            return None, RedirectResponse(
                url="/my-orders",
                status_code=HTTP_303_SEE_OTHER
            )

        return user, None

    finally:
        db.close()


# API dokümantasyonu - yalnızca yönetici
@app.get("/docs", include_in_schema=False)
def custom_swagger_docs(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return get_swagger_ui_html(
        openapi_url="/openapi.json",
        title="StockMaster API Yönetimi"
    )


@app.get("/redoc", include_in_schema=False)
def custom_redoc_docs(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return get_redoc_html(
        openapi_url="/openapi.json",
        title="StockMaster API Dokümantasyonu"
    )


@app.get("/openapi.json", include_in_schema=False)
def custom_openapi(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return JSONResponse(app.openapi())


# Ana sayfa
@app.get("/")
def dashboard(request: Request):
    db = SessionLocal()

    try:
        user = get_logged_in_user(request, db)

        if not user:
            return RedirectResponse("/login", status_code=303)

        if user.role != "admin":
            return RedirectResponse("/my-orders", status_code=303)

        total_products = db.query(
            func.count(Product.id)
        ).filter(
            Product.user_id == user.id
        ).scalar() or 0

        total_customers = db.query(
            func.count(Customer.id)
        ).filter(
            Customer.user_id == user.id
        ).scalar() or 0

        total_orders = db.query(
            func.count(Order.id)
        ).filter(
            Order.user_id == user.id
        ).scalar() or 0

        total_sales = db.query(
            func.coalesce(func.sum(Order.total_amount), 0)
        ).filter(
            Order.user_id == user.id,
            Order.status != "Cancelled"
        ).scalar() or 0

        recent_orders = db.query(Order).filter(
            Order.user_id == user.id
        ).order_by(
            Order.id.desc()
        ).limit(5).all()

        low_stock_products = db.query(Product).filter(
            Product.user_id == user.id,
            Product.stock_quantity <= 5
        ).all()

        return templates.TemplateResponse(
            "dashboard.html",
            {
                "request": request,
                "user": user,
                "total_products": total_products,
                "total_customers": total_customers,
                "total_orders": total_orders,
                "total_sales": float(total_sales),
                "recent_orders": recent_orders,
                "low_stock_products": low_stock_products
            }
        )

    finally:
        db.close()


# Ürün yönetimi
@app.get("/product-management")
def product_management(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "products.html",
        {"request": request, "user": user}
    )


# Müşteri yönetimi
@app.get("/customer-management")
def customer_management(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "customers.html",
        {"request": request, "user": user}
    )


# Sipariş yönetimi - yönetici
@app.get("/order-management")
def order_management(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "orders.html",
        {"request": request, "user": user}
    )


# Raporlar
@app.get("/reports-page")
def reports_page(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "reports.html",
        {"request": request, "user": user}
    )


# Müşteri sipariş takip sayfası
@app.get("/my-orders")
def my_orders_page(request: Request):
    db = SessionLocal()

    try:
        user = get_logged_in_user(request, db)

        if not user:
            return RedirectResponse("/login", status_code=303)

        if user.role == "admin":
            return RedirectResponse("/", status_code=303)

        return templates.TemplateResponse(
            "my_orders.html",
            {"request": request, "user": user}
        )

    finally:
        db.close()


# Giriş ve kayıt sayfası
@app.get("/login")
def login_page(request: Request):
    return templates.TemplateResponse(
        "auth.html",
        {"request": request}
    )


import os

from dotenv import load_dotenv

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.templating import Jinja2Templates
from fastapi.responses import RedirectResponse, JSONResponse
from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html

from sqlalchemy import func, inspect, text

from starlette.middleware.sessions import SessionMiddleware
from starlette.status import HTTP_303_SEE_OTHER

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


# --------------------------------------------------
# OTURUM GÜVENLİK AYARLARI
# --------------------------------------------------

SESSION_SECRET_KEY = os.getenv("SESSION_SECRET_KEY")

if not SESSION_SECRET_KEY:
    raise RuntimeError(
        "SESSION_SECRET_KEY bulunamadı. "
        "Proje ana dizinindeki .env dosyasına "
        "SESSION_SECRET_KEY ekleyin."
    )

SESSION_HTTPS_ONLY = (
    os.getenv("SESSION_HTTPS_ONLY", "false").lower() == "true"
)


# --------------------------------------------------
# FASTAPI UYGULAMASI
# --------------------------------------------------

app = FastAPI(
    title="StockMaster",
    description="Stok ve Sipariş Yönetim Sistemi",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)


# --------------------------------------------------
# CORS AYARLARI
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=[
        "GET",
        "POST",
        "PUT",
        "DELETE",
        "OPTIONS"
    ],
    allow_headers=[
        "Content-Type",
        "Authorization"
    ]
)


# --------------------------------------------------
# OTURUM AYARLARI
# --------------------------------------------------

app.add_middleware(
    SessionMiddleware,
    secret_key=SESSION_SECRET_KEY,
    same_site="lax",
    https_only=SESSION_HTTPS_ONLY,
    max_age=60 * 60 * 12
)


templates = Jinja2Templates(directory="app/templates")


# --------------------------------------------------
# API ROUTER BAĞLANTILARI
# --------------------------------------------------

app.include_router(products_router)
app.include_router(customers_router)
app.include_router(orders_router)
app.include_router(reports_router)
app.include_router(auth_router)


# --------------------------------------------------
# VERİTABANI
# --------------------------------------------------

Base.metadata.create_all(bind=engine)


# --------------------------------------------------
# VERİTABANI KOLON KONTROLÜ
# --------------------------------------------------

def ensure_role_column():
    inspector = inspect(engine)

    if not inspector.has_table("users"):
        raise RuntimeError(
            "Users tablosu bulunamadı."
        )

    columns = [
        column["name"]
        for column in inspector.get_columns("users")
    ]

    if "role" not in columns:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "ALTER TABLE users "
                    "ADD COLUMN role VARCHAR(20) "
                    "NOT NULL DEFAULT 'user'"
                )
            )


ensure_role_column()


# --------------------------------------------------
# REACT - FASTAPI BAĞLANTI TESTİ
# --------------------------------------------------

@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "message": "StockMaster API çalışıyor"
    }


# --------------------------------------------------
# GİRİŞ YAPAN KULLANICIYI KONTROL ET
# --------------------------------------------------

def get_logged_in_user(request: Request, db):
    user_id = request.session.get("user_id")

    if not user_id:
        return None

    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        request.session.clear()
        return None

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user:
        request.session.clear()
        return None

    return user


# --------------------------------------------------
# YÖNETİCİ KONTROLÜ
# --------------------------------------------------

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


# --------------------------------------------------
# API DOKÜMANTASYONU - YALNIZCA YÖNETİCİ
# --------------------------------------------------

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


# --------------------------------------------------
# ANA SAYFA
# --------------------------------------------------

@app.get("/")
def dashboard(request: Request):
    db = SessionLocal()

    try:
        user = get_logged_in_user(request, db)

        if not user:
            return RedirectResponse(
                "/login",
                status_code=HTTP_303_SEE_OTHER
            )

        if user.role != "admin":
            return RedirectResponse(
                "/my-orders",
                status_code=HTTP_303_SEE_OTHER
            )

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
            func.coalesce(
                func.sum(Order.total_amount),
                0
            )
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


# --------------------------------------------------
# ÜRÜN YÖNETİMİ
# --------------------------------------------------

@app.get("/product-management")
def product_management(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "products.html",
        {
            "request": request,
            "user": user
        }
    )


# --------------------------------------------------
# MÜŞTERİ YÖNETİMİ
# --------------------------------------------------

@app.get("/customer-management")
def customer_management(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "customers.html",
        {
            "request": request,
            "user": user
        }
    )


# --------------------------------------------------
# SİPARİŞ YÖNETİMİ
# --------------------------------------------------

@app.get("/order-management")
def order_management(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "orders.html",
        {
            "request": request,
            "user": user
        }
    )


# --------------------------------------------------
# RAPORLAR
# --------------------------------------------------

@app.get("/reports-page")
def reports_page(request: Request):
    user, response = require_admin_page(request)

    if response:
        return response

    return templates.TemplateResponse(
        "reports.html",
        {
            "request": request,
            "user": user
        }
    )


# --------------------------------------------------
# MÜŞTERİ SİPARİŞ TAKİP SAYFASI
# --------------------------------------------------

@app.get("/my-orders")
def my_orders_page(request: Request):
    db = SessionLocal()

    try:
        user = get_logged_in_user(request, db)

        if not user:
            return RedirectResponse(
                "/login",
                status_code=HTTP_303_SEE_OTHER
            )

        if user.role == "admin":
            return RedirectResponse(
                "/",
                status_code=HTTP_303_SEE_OTHER
            )

        return templates.TemplateResponse(
            "my_orders.html",
            {
                "request": request,
                "user": user
            }
        )

    finally:
        db.close()


# --------------------------------------------------
# GİRİŞ VE KAYIT SAYFASI
# --------------------------------------------------

@app.get("/login")
def login_page(request: Request):
    return templates.TemplateResponse(
        "auth.html",
        {
            "request": request
        }
    )

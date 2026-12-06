
from typing import Optional
from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.user import User
from app.core.security import require_admin


router = APIRouter(prefix="/reports", tags=["Reports"])


# --------------------------------------------------
# ORTAK YARDIMCI FONKSİYONLAR
# --------------------------------------------------

def get_date_range(start_date: date, end_date: date):
    if start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="Başlangıç tarihi bitiş tarihinden sonra olamaz."
        )

    try:
        start = datetime.combine(start_date, time.min)
        end = datetime.combine(
            end_date + timedelta(days=1),
            time.min
        )

    except OverflowError:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz tarih aralığı."
        )

    return start, end


def get_sales_query(db: Session, user: User):
    """
    Yalnızca giriş yapan yöneticinin kendi mağazasına
    ait ve iptal edilmemiş siparişlerini getirir.
    """
    return db.query(Order).filter(
        Order.user_id == user.id,
        Order.status != "Cancelled"
    )


# --------------------------------------------------
# GÜNLÜK SATIŞ RAPORU
# GET /reports/daily?report_date=2026-12-06
# --------------------------------------------------

@router.get("/daily")
def daily_report(
    report_date: Optional[date] = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    selected_date = report_date or date.today()

    try:
        start = datetime.combine(
            selected_date,
            time.min
        )

        end = start + timedelta(days=1)

    except OverflowError:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz rapor tarihi."
        )

    result = get_sales_query(db, user).filter(
        Order.created_at >= start,
        Order.created_at < end
    ).with_entities(
        func.count(Order.id),
        func.coalesce(
            func.sum(Order.total_amount),
            0
        )
    ).first()

    return {
        "date": selected_date.isoformat(),
        "order_count": result[0],
        "total_sales": float(result[1] or 0)
    }


# --------------------------------------------------
# AYLIK SATIŞ RAPORU
# GET /reports/monthly?year=2026&month=12
# --------------------------------------------------

@router.get("/monthly")
def monthly_report(
    year: Optional[int] = None,
    month: Optional[int] = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    today = date.today()

    selected_year = (
        year if year is not None else today.year
    )

    selected_month = (
        month if month is not None else today.month
    )

    if selected_month < 1 or selected_month > 12:
        raise HTTPException(
            status_code=400,
            detail="Ay değeri 1 ile 12 arasında olmalıdır."
        )

    if selected_year < 1 or selected_year > 9999:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz yıl."
        )

    start = datetime(
        selected_year,
        selected_month,
        1
    )

    if selected_month == 12:

        if selected_year == 9999:
            raise HTTPException(
                status_code=400,
                detail="Geçersiz tarih aralığı."
            )

        end = datetime(
            selected_year + 1,
            1,
            1
        )

    else:
        end = datetime(
            selected_year,
            selected_month + 1,
            1
        )

    result = get_sales_query(db, user).filter(
        Order.created_at >= start,
        Order.created_at < end
    ).with_entities(
        func.count(Order.id),
        func.coalesce(
            func.sum(Order.total_amount),
            0
        )
    ).first()

    return {
        "year": selected_year,
        "month": selected_month,
        "order_count": result[0],
        "total_sales": float(result[1] or 0)
    }


# --------------------------------------------------
# GENEL SATIŞ ÖZETİ
# GET /reports/summary
# --------------------------------------------------

@router.get("/summary")
def sales_summary(
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    orders = db.query(Order).filter(
        Order.user_id == user.id
    )

    total_orders = orders.count()

    cancelled_orders = orders.filter(
        Order.status == "Cancelled"
    ).count()

    completed_orders = orders.filter(
        Order.status == "Delivered"
    ).count()

    active_orders = total_orders - cancelled_orders

    total_sales = get_sales_query(
        db,
        user
    ).with_entities(
        func.coalesce(
            func.sum(Order.total_amount),
            0
        )
    ).scalar()

    return {
        "total_orders": total_orders,
        "active_orders": active_orders,
        "cancelled_orders": cancelled_orders,
        "completed_orders": completed_orders,
        "total_sales": float(total_sales or 0)
    }


# --------------------------------------------------
# EN ÇOK SATILAN ÜRÜNLER
# GET /reports/top-products?limit=5
# --------------------------------------------------

@router.get("/top-products")
def top_products(
    limit: int = Query(default=5, ge=1, le=20),
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    # Tarih kontrolü
    if (
        start_date is not None
        and end_date is not None
        and start_date > end_date
    ):
        raise HTTPException(
            status_code=400,
            detail="Başlangıç tarihi bitiş tarihinden sonra olamaz."
        )

    query = (
        db.query(
            Product.id.label("product_id"),
            Product.name.label("product_name"),
            func.sum(
                OrderItem.quantity
            ).label("total_quantity"),
            func.sum(
                OrderItem.quantity * OrderItem.unit_price
            ).label("total_revenue")
        )
        .join(
            OrderItem,
            OrderItem.product_id == Product.id
        )
        .join(
            Order,
            Order.id == OrderItem.order_id
        )
        .filter(
            Order.user_id == user.id,
            Order.status != "Cancelled",
            Product.user_id == user.id
        )
    )

    # İki tarih de verilmişse
    if start_date is not None and end_date is not None:

        start, end = get_date_range(
            start_date,
            end_date
        )

        query = query.filter(
            Order.created_at >= start,
            Order.created_at < end
        )

    # Yalnızca başlangıç tarihi verilmişse
    elif start_date is not None:

        start = datetime.combine(
            start_date,
            time.min
        )

        query = query.filter(
            Order.created_at >= start
        )

    # Yalnızca bitiş tarihi verilmişse
    elif end_date is not None:

        try:
            end = datetime.combine(
                end_date + timedelta(days=1),
                time.min
            )

        except OverflowError:
            raise HTTPException(
                status_code=400,
                detail="Geçersiz bitiş tarihi."
            )

        query = query.filter(
            Order.created_at < end
        )

    results = (
        query
        .group_by(
            Product.id,
            Product.name
        )
        .order_by(
            func.sum(
                OrderItem.quantity
            ).desc()
        )
        .limit(limit)
        .all()
    )

    return [
        {
            "product_id": item.product_id,
            "product_name": item.product_name,
            "total_quantity": int(
                item.total_quantity or 0
            ),
            "total_revenue": float(
                item.total_revenue or 0
            )
        }
        for item in results
    ]


# --------------------------------------------------
# TARİH ARALIĞINA GÖRE SATIŞ RAPORU
# GET /reports/range?start_date=2026-12-01&end_date=2026-12-06
# --------------------------------------------------

@router.get("/range")
def date_range_report(
    start_date: date,
    end_date: date,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    start, end = get_date_range(
        start_date,
        end_date
    )

    result = get_sales_query(db, user).filter(
        Order.created_at >= start,
        Order.created_at < end
    ).with_entities(
        func.count(Order.id),
        func.coalesce(
            func.sum(Order.total_amount),
            0
        )
    ).first()

    return {
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "order_count": result[0],
        "total_sales": float(result[1] or 0)
    }

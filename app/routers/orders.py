
from typing import Optional

from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from app.database import get_db
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.customer import Customer
from app.models.user import User
from app.core.security import get_current_user, require_admin


router = APIRouter(prefix="/orders", tags=["Orders"])


# --------------------------------------------------
# SİPARİŞLERİ LİSTELE
# --------------------------------------------------

@router.get("/")
def list_orders(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    query = db.query(Order)

    if user.role != "admin":
        if not user.customer_id:
            return []

        query = query.filter(
            Order.customer_id == user.customer_id
        )

    orders = query.order_by(Order.id.desc()).all()

    result = []

    for order in orders:
        items = (
            db.query(OrderItem, Product.name)
            .join(Product, Product.id == OrderItem.product_id)
            .filter(OrderItem.order_id == order.id)
            .all()
        )

        result.append({
            "id": order.id,
            "customer_id": order.customer_id,
            "total_amount": float(order.total_amount or 0),
            "status": order.status,
            "created_at": (
                order.created_at.isoformat()
                if order.created_at else None
            ),
            "items": [
                {
                    "product_id": item.product_id,
                    "product_name": product_name,
                    "quantity": item.quantity,
                    "unit_price": float(item.unit_price or 0)
                }
                for item, product_name in items
            ]
        })

    return result


# --------------------------------------------------
# MÜŞTERİ ÜRÜN KATALOĞU
# --------------------------------------------------

@router.get("/catalog")
def list_catalog(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    if user.role == "admin":
        raise HTTPException(
            status_code=403,
            detail="Bu katalog müşteri hesapları içindir."
        )

    if not user.customer_id:
        raise HTTPException(
            status_code=403,
            detail="Hesabınıza bağlı müşteri kaydı bulunamadı."
        )

    admin_ids = [
        row.id
        for row in db.query(User.id).filter(
            User.role == "admin"
        ).all()
    ]

    if not admin_ids:
        return []

    products = db.query(Product).filter(
        Product.user_id.in_(admin_ids),
        Product.stock_quantity > 0
    ).order_by(Product.name.asc()).all()

    return [
        {
            "id": product.id,
            "name": product.name,
            "description": product.description or "",
            "price": float(product.price),
            "stock_quantity": product.stock_quantity
        }
        for product in products
    ]


# --------------------------------------------------
# SİPARİŞ OLUŞTUR
# Yönetici de müşteri de kullanabilir.
# --------------------------------------------------

@router.post("/")
def create_order(
    product_id: list[int] = Form(...),
    quantity: list[int] = Form(...),
    customer_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    if not product_id or len(product_id) != len(quantity):
        raise HTTPException(
            status_code=400,
            detail="Ürün ve adet bilgileri eksik veya hatalı."
        )

    if len(product_id) > 50:
        raise HTTPException(
            status_code=400,
            detail="Bir siparişte en fazla 50 ürün çeşidi olabilir."
        )

    # Müşteri kendi müşteri kaydını kullanır.
    if user.role == "admin":
        if not customer_id:
            raise HTTPException(
                status_code=400,
                detail="Lütfen müşteri seçin."
            )

        customer = db.query(Customer).filter(
            Customer.id == customer_id
        ).first()

        if not customer:
            raise HTTPException(
                status_code=404,
                detail="Müşteri bulunamadı."
            )

    else:
        if not user.customer_id:
            raise HTTPException(
                status_code=403,
                detail="Hesabınıza bağlı müşteri kaydı bulunamadı."
            )

        customer = db.query(Customer).filter(
            Customer.id == user.customer_id
        ).first()

        if not customer:
            raise HTTPException(
                status_code=404,
                detail="Müşteri kaydınız bulunamadı."
            )

    # Aynı ürün birden fazla gönderilirse adetleri birleştir.
    requested_items = {}

    for pid, qty in zip(product_id, quantity):
        if qty < 1 or qty > 1000:
            raise HTTPException(
                status_code=400,
                detail="Ürün adedi 1 ile 1000 arasında olmalıdır."
            )

        requested_items[pid] = requested_items.get(pid, 0) + qty

    try:
        selected_products = []
        total_amount = 0

        for pid, qty in requested_items.items():
            product = db.query(Product).filter(
                Product.id == pid
            ).with_for_update().first()

            if not product:
                raise HTTPException(
                    status_code=404,
                    detail=f"{pid} numaralı ürün bulunamadı."
                )

            # Müşteri yalnızca yönetici tarafından eklenen ürünleri alabilir.
            if user.role != "admin":
                owner = db.query(User).filter(
                    User.id == product.user_id,
                    User.role == "admin"
                ).first()

                if not owner:
                    raise HTTPException(
                        status_code=403,
                        detail="Bu ürün siparişe uygun değil."
                    )

            elif product.user_id != user.id:
                raise HTTPException(
                    status_code=403,
                    detail="Bu ürünü sipariş etme yetkiniz yok."
                )

            if product.stock_quantity < qty:
                raise HTTPException(
                    status_code=400,
                    detail=f"{product.name} için yeterli stok bulunmuyor. Mevcut stok: {product.stock_quantity}"
                )

            unit_price = product.price
            total_amount += unit_price * qty

            selected_products.append({
                "product": product,
                "quantity": qty,
                "unit_price": unit_price
            })

        # Siparişin sahibi ürünlerin yöneticisidir.
        # Böylece mevcut yönetici raporları çalışmaya devam eder.
        owner_id = selected_products[0]["product"].user_id

        if any(
            item["product"].user_id != owner_id
            for item in selected_products
        ):
            raise HTTPException(
                status_code=400,
                detail="Farklı mağazalara ait ürünler aynı siparişte bulunamaz."
            )

        order = Order(
            user_id=owner_id,
            customer_id=customer.id,
            total_amount=total_amount,
            status="Pending"
        )

        db.add(order)
        db.flush()

        for item in selected_products:
            product = item["product"]
            qty = item["quantity"]

            order_item = OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=qty,
                unit_price=item["unit_price"]
            )

            product.stock_quantity -= qty
            db.add(order_item)

        db.commit()
        db.refresh(order)

        return {
            "message": "Siparişiniz başarıyla oluşturuldu!",
            "order_id": order.id,
            "total_amount": float(total_amount),
            "status": order.status
        }

    except HTTPException:
        db.rollback()
        raise

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Sipariş oluşturulurken bir veritabanı hatası oluştu."
        )


# --------------------------------------------------
# SİPARİŞ DURUMUNU GÜNCELLE
# Yalnızca yönetici kullanabilir.
# --------------------------------------------------

@router.put("/{order_id}/status")
def update_order_status(
    order_id: int,
    status: str = Form(...),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    allowed_statuses = {
        "Pending",
        "Preparing",
        "Packing",
        "Shipped",
        "Delivered",
        "Cancelled"
    }

    if status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail="Geçersiz sipariş durumu."
        )

    order = db.query(Order).filter(
        Order.id == order_id
    ).first()

    if not order:
        raise HTTPException(
            status_code=404,
            detail="Sipariş bulunamadı."
        )

    order.status = status

    db.commit()
    db.refresh(order)

    return {
        "message": "Sipariş durumu güncellendi.",
        "order_id": order.id,
        "status": order.status
    }

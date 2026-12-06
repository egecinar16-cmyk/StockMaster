
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy import update

from app.database import get_db
from app.models.order import Order, OrderItem
from app.models.product import Product
from app.models.customer import Customer
from app.models.user import User
from app.core.security import get_current_user, require_admin


router = APIRouter(prefix="/orders", tags=["Orders"])


# --------------------------------------------------
# SİPARİŞLERİ LİSTELE
# Yönetici kendi mağazasının siparişlerini,
# müşteri yalnızca kendi siparişlerini görür.
# --------------------------------------------------

@router.get("/")
def list_orders(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    query = db.query(Order)

    if user.role == "admin":
        query = query.filter(
            Order.user_id == user.id
        )

    else:
        if not user.customer_id:
            return []

        customer = db.query(Customer).filter(
            Customer.id == user.customer_id
        ).first()

        if not customer:
            return []

        query = query.filter(
            Order.customer_id == customer.id,
            Order.user_id == customer.user_id
        )

    orders = query.order_by(
        Order.id.desc()
    ).all()

    result = []

    for order in orders:

        customer = db.query(Customer).filter(
            Customer.id == order.customer_id
        ).first()

        items = (
            db.query(OrderItem, Product.name)
            .join(
                Product,
                Product.id == OrderItem.product_id
            )
            .filter(
                OrderItem.order_id == order.id
            )
            .all()
        )

        result.append({
            "id": order.id,
            "customer_id": order.customer_id,
            "customer_name": (
                customer.full_name
                if customer
                else "Bilinmeyen müşteri"
            ),
            "customer_email": (
                customer.email
                if customer
                else None
            ),
            "total_amount": float(
                order.total_amount or 0
            ),
            "status": order.status,
            "created_at": (
                order.created_at.isoformat()
                if order.created_at
                else None
            ),
            "items": [
                {
                    "product_id": item.product_id,
                    "product_name": product_name,
                    "quantity": item.quantity,
                    "unit_price": float(
                        item.unit_price or 0
                    ),
                    "subtotal": (
                        float(item.unit_price or 0)
                        * item.quantity
                    )
                }
                for item, product_name in items
            ]
        })

    return result


# --------------------------------------------------
# MÜŞTERİ ÜRÜN KATALOĞU
# Müşteri yalnızca bağlı olduğu mağazanın
# stokta bulunan ürünlerini görebilir.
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

    customer = db.query(Customer).filter(
        Customer.id == user.customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Müşteri kaydınız bulunamadı."
        )

    if not customer.user_id:
        return []

    owner = db.query(User).filter(
        User.id == customer.user_id,
        User.role == "admin"
    ).first()

    if not owner:
        return []

    products = db.query(Product).filter(
        Product.user_id == customer.user_id,
        Product.stock_quantity > 0
    ).order_by(
        Product.name.asc()
    ).all()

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
# Yönetici veya müşteri kullanabilir.
# --------------------------------------------------

@router.post("/")
def create_order(
    product_id: list[int] = Form(...),
    quantity: list[int] = Form(...),
    customer_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user)
):
    if (
        not product_id
        or len(product_id) != len(quantity)
    ):
        raise HTTPException(
            status_code=400,
            detail="Ürün ve adet bilgileri eksik veya hatalı."
        )

    if len(product_id) > 50:
        raise HTTPException(
            status_code=400,
            detail="Bir siparişte en fazla 50 ürün çeşidi olabilir."
        )

    # Sipariş müşterisini belirle.
    if user.role == "admin":

        if not customer_id:
            raise HTTPException(
                status_code=400,
                detail="Lütfen müşteri seçin."
            )

        customer = db.query(Customer).filter(
            Customer.id == customer_id,
            Customer.user_id == user.id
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

    # Müşterinin geçerli bir yöneticiye bağlı olduğunu kontrol et.
    if not customer.user_id:
        raise HTTPException(
            status_code=400,
            detail="Müşterinin bağlı olduğu mağaza bulunamadı."
        )

    owner = db.query(User).filter(
        User.id == customer.user_id,
        User.role == "admin"
    ).first()

    if not owner:
        raise HTTPException(
            status_code=400,
            detail="Müşterinin bağlı olduğu mağaza geçerli değil."
        )

    # Aynı ürün birden fazla gönderilmişse adetleri birleştir.
    requested_items = {}

    for pid, qty in zip(product_id, quantity):

        if qty < 1 or qty > 1000:
            raise HTTPException(
                status_code=400,
                detail="Ürün adedi 1 ile 1000 arasında olmalıdır."
            )

        requested_items[pid] = (
            requested_items.get(pid, 0) + qty
        )

        if requested_items[pid] > 1000:
            raise HTTPException(
                status_code=400,
                detail="Bir ürünün sipariş adedi en fazla 1000 olabilir."
            )

    try:
        selected_products = []
        total_amount = Decimal("0.00")

        # Ürünleri kontrol et ve sipariş toplamını hesapla.
        for pid, qty in requested_items.items():

            product = db.query(Product).filter(
                Product.id == pid,
                Product.user_id == customer.user_id
            ).first()

            if not product:
                raise HTTPException(
                    status_code=404,
                    detail=f"{pid} numaralı ürün bulunamadı."
                )

            if product.price is None:
                raise HTTPException(
                    status_code=400,
                    detail=f"{product.name} ürününün fiyatı geçersiz."
                )

            unit_price = Decimal(str(product.price))

            if not unit_price.is_finite() or unit_price < 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"{product.name} ürününün fiyatı geçersiz."
                )

            total_amount += unit_price * qty

            selected_products.append({
                "product": product,
                "quantity": qty,
                "unit_price": unit_price
            })

        if not selected_products:
            raise HTTPException(
                status_code=400,
                detail="Sipariş için en az bir ürün seçmelisiniz."
            )

        # Siparişi oluştur.
        order = Order(
            user_id=customer.user_id,
            customer_id=customer.id,
            total_amount=total_amount,
            status="Pending"
        )

        db.add(order)
        db.flush()

        # Stokları koşullu ve atomik olarak düş.
        for item in selected_products:

            product = item["product"]
            qty = item["quantity"]

            stock_update = db.execute(
                update(Product)
                .where(
                    Product.id == product.id,
                    Product.user_id == customer.user_id,
                    Product.stock_quantity >= qty
                )
                .values(
                    stock_quantity=Product.stock_quantity - qty
                )
            )

            if stock_update.rowcount != 1:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"{product.name} için yeterli stok bulunmuyor "
                        "veya stok sipariş sırasında değişti."
                    )
                )

            order_item = OrderItem(
                order_id=order.id,
                product_id=product.id,
                quantity=qty,
                unit_price=item["unit_price"]
            )

            db.add(order_item)

        db.commit()
        db.refresh(order)

        return {
            "message": "Sipariş başarıyla oluşturuldu!",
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

    try:
        order = db.query(Order).filter(
            Order.id == order_id,
            Order.user_id == admin.id
        ).first()

        if not order:
            raise HTTPException(
                status_code=404,
                detail="Sipariş bulunamadı."
            )

        old_status = order.status

        if old_status == "Cancelled":
            raise HTTPException(
                status_code=400,
                detail="İptal edilmiş siparişin durumu tekrar değiştirilemez."
            )

        if (
            old_status == "Delivered"
            and status == "Cancelled"
        ):
            raise HTTPException(
                status_code=400,
                detail="Teslim edilmiş sipariş iptal edilemez."
            )

        if old_status == status:
            return {
                "message": "Sipariş zaten bu durumda.",
                "order_id": order.id,
                "status": order.status
            }

        # Sipariş durumunu eski durumla eşleşiyorsa güncelle.
        # Böylece aynı siparişin eş zamanlı iptalinde
        # stokların iki kez iade edilmesi engellenir.
        status_update = db.execute(
            update(Order)
            .where(
                Order.id == order.id,
                Order.user_id == admin.id,
                Order.status == old_status
            )
            .values(status=status)
        )

        if status_update.rowcount != 1:
            raise HTTPException(
                status_code=409,
                detail="Sipariş başka bir işlem tarafından güncellendi. Tekrar deneyin."
            )

        # Sipariş iptal edilirse stokları atomik olarak geri yükle.
        if status == "Cancelled":

            order_items = db.query(OrderItem).filter(
                OrderItem.order_id == order.id
            ).all()

            for item in order_items:

                db.execute(
                    update(Product)
                    .where(
                        Product.id == item.product_id,
                        Product.user_id == admin.id
                    )
                    .values(
                        stock_quantity=(
                            Product.stock_quantity + item.quantity
                        )
                    )
                )

        db.commit()

        return {
            "message": "Sipariş durumu başarıyla güncellendi.",
            "order_id": order.id,
            "status": status
        }

    except HTTPException:
        db.rollback()
        raise

    except SQLAlchemyError:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Sipariş durumu güncellenirken veritabanı hatası oluştu."
        )

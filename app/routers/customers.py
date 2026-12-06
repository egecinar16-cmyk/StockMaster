
from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError, IntegrityError

from app.database import get_db
from app.models.customer import Customer
from app.models.user import User
from app.models.order import Order
from app.core.security import require_admin, hash_password


router = APIRouter(prefix="/customers", tags=["Customers"])


# E-posta adresini standart hâle getir
def normalize_email(email: str):
    email = email.strip().lower() if email else ""

    if not email:
        return None

    if "@" not in email or email.startswith("@") or email.endswith("@"):
        raise HTTPException(
            status_code=400,
            detail="Geçerli bir e-posta adresi girilmelidir."
        )

    return email


# Müşterileri yalnızca yönetici ve kendi kayıtları için listele
@router.get("/")
def list_customers(
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    return db.query(Customer).filter(
        Customer.user_id == user.id
    ).all()


# Yeni müşteri ekle
@router.post("/")
def create_customer(
    full_name: str = Form(...),
    email: str = Form(""),
    phone: str = Form(""),
    address: str = Form(""),
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    full_name = full_name.strip()
    email = normalize_email(email)

    if not full_name:
        raise HTTPException(
            status_code=400,
            detail="Müşteri adı boş bırakılamaz."
        )

    customer = Customer(
        user_id=user.id,
        full_name=full_name,
        email=email,
        phone=phone.strip(),
        address=address.strip()
    )

    try:
        db.add(customer)
        db.commit()
        db.refresh(customer)

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Müşteri kaydedilirken bir veritabanı hatası oluştu."
        )

    return {
        "message": "Müşteri başarıyla eklendi!",
        "customer": customer
    }


# Müşteriye giriş hesabı oluştur
@router.post("/{customer_id}/account")
def create_customer_account(
    customer_id: int,
    username: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    username = username.strip()

    if len(username) < 3:
        raise HTTPException(
            status_code=400,
            detail="Kullanıcı adı en az 3 karakter olmalıdır."
        )

    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Şifre en az 8 karakter olmalıdır."
        )

    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.user_id == admin.id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Müşteri bulunamadı."
        )

    if not customer.email:
        raise HTTPException(
            status_code=400,
            detail="Hesap oluşturmak için müşterinin e-posta adresi gereklidir."
        )

    linked_account = db.query(User).filter(
        User.customer_id == customer.id
    ).first()

    if linked_account:
        raise HTTPException(
            status_code=400,
            detail="Bu müşterinin zaten bir giriş hesabı var."
        )

    existing_account = db.query(User).filter(
        (User.username == username) |
        (User.email == customer.email)
    ).first()

    if existing_account:
        raise HTTPException(
            status_code=400,
            detail="Bu kullanıcı adı veya e-posta başka bir hesapta kullanılıyor."
        )

    account = User(
        username=username,
        email=customer.email,
        hashed_password=hash_password(password),
        role="user",
        customer_id=customer.id
    )

    try:
        db.add(account)
        db.commit()
        db.refresh(account)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Bu kullanıcı adı veya e-posta başka bir hesapta kullanılıyor."
        )

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Müşteri hesabı oluşturulurken bir veritabanı hatası oluştu."
        )

    return {
        "message": "Müşteri giriş hesabı başarıyla oluşturuldu.",
        "username": account.username
    }


# Müşteri bilgilerini güncelle
@router.put("/{customer_id}")
def update_customer(
    customer_id: int,
    full_name: str = Form(...),
    email: str = Form(""),
    phone: str = Form(""),
    address: str = Form(""),
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.user_id == user.id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Müşteri bulunamadı."
        )

    full_name = full_name.strip()
    email = normalize_email(email)

    if not full_name:
        raise HTTPException(
            status_code=400,
            detail="Müşteri adı boş bırakılamaz."
        )

    linked_account = db.query(User).filter(
        User.customer_id == customer.id
    ).first()

    if linked_account and not email:
        raise HTTPException(
            status_code=400,
            detail="Giriş hesabı bulunan müşterinin e-posta adresi boş bırakılamaz."
        )

    if linked_account and email:
        existing_email = db.query(User).filter(
            User.email == email,
            User.id != linked_account.id
        ).first()

        if existing_email:
            raise HTTPException(
                status_code=400,
                detail="Bu e-posta adresi başka bir hesapta kullanılıyor."
            )

        linked_account.email = email

    customer.full_name = full_name
    customer.email = email
    customer.phone = phone.strip()
    customer.address = address.strip()

    try:
        db.commit()
        db.refresh(customer)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Bu e-posta adresi başka bir hesapta kullanılıyor."
        )

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Müşteri güncellenirken bir veritabanı hatası oluştu."
        )

    return {
        "message": "Müşteri başarıyla güncellendi!",
        "customer": customer
    }


# Müşteriyi sil
@router.delete("/{customer_id}")
def delete_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    customer = db.query(Customer).filter(
        Customer.id == customer_id,
        Customer.user_id == user.id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Müşteri bulunamadı."
        )

    linked_account = db.query(User).filter(
        User.customer_id == customer.id
    ).first()

    if linked_account:
        raise HTTPException(
            status_code=400,
            detail="Bu müşterinin giriş hesabı var. Önce hesap bağlantısını kaldırmalısınız."
        )

    # Müşteriye bağlı herhangi bir sipariş varsa silme
    linked_order = db.query(Order).filter(
        Order.customer_id == customer.id
    ).first()

    if linked_order:
        raise HTTPException(
            status_code=400,
            detail="Bu müşteriye ait siparişler bulunduğu için müşteri silinemez."
        )

    try:
        db.delete(customer)
        db.commit()

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Müşteri silinirken bir veritabanı hatası oluştu."
        )

    return {
        "message": "Müşteri başarıyla silindi!"
    }

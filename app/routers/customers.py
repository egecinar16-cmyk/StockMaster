
from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.customer import Customer
from app.models.user import User
from app.core.security import get_current_user, require_admin, hash_password


router = APIRouter(prefix="/customers", tags=["Customers"])


# Tüm müşterileri yalnızca yönetici görebilir
@router.get("/")
def list_customers(
    db: Session = Depends(get_db),
    user: User = Depends(require_admin)
):
    return db.query(Customer).all()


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
    customer = Customer(
        user_id=user.id,
        full_name=full_name,
        email=email.strip().lower() if email else None,
        phone=phone,
        address=address
    )

    db.add(customer)
    db.commit()
    db.refresh(customer)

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
        Customer.id == customer_id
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

    existing_account = db.query(User).filter(
        (User.username == username) |
        (User.email == customer.email)
    ).first()

    if existing_account:
        raise HTTPException(
            status_code=400,
            detail="Bu kullanıcı adı veya e-posta başka bir hesapta kullanılıyor."
        )

    linked_account = db.query(User).filter(
        User.customer_id == customer.id
    ).first()

    if linked_account:
        raise HTTPException(
            status_code=400,
            detail="Bu müşterinin zaten bir giriş hesabı var."
        )

    account = User(
        username=username,
        email=customer.email,
        hashed_password=hash_password(password),
        role="user",
        customer_id=customer.id
    )

    db.add(account)
    db.commit()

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
        Customer.id == customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Müşteri bulunamadı."
        )

    customer.full_name = full_name
    customer.email = email.strip().lower() if email else None
    customer.phone = phone
    customer.address = address

    db.commit()
    db.refresh(customer)

    return {
        "message": "Müşteri güncellendi!",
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
        Customer.id == customer_id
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

    db.delete(customer)
    db.commit()

    return {
        "message": "Müşteri silindi!"
    }

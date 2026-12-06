 
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session
from passlib.context import CryptContext
from passlib.exc import UnknownHashError

from app.database import get_db
from app.models.user import User


# Şifre güvenliği
pwd_context = CryptContext(
    schemes=["pbkdf2_sha256"],
    deprecated="auto"
)


# Şifreyi güvenli şekilde hash'le
def hash_password(password: str) -> str:
    if not password:
        raise ValueError("Şifre boş olamaz.")

    return pwd_context.hash(password)


# Girilen şifreyi kayıtlı hash ile karşılaştır
def verify_password(
    plain_password: str,
    hashed_password: str
) -> bool:
    if not plain_password or not hashed_password:
        return False

    try:
        return pwd_context.verify(
            plain_password,
            hashed_password
        )
    except (UnknownHashError, ValueError, TypeError):
        return False


# Giriş yapmış kullanıcıyı kontrol et
def get_current_user(
    request: Request,
    db: Session = Depends(get_db)
):
    user_id = request.session.get("user_id")

    if user_id is None:
        raise HTTPException(
            status_code=401,
            detail="Bu işlem için giriş yapmalısınız."
        )

    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        request.session.clear()

        raise HTTPException(
            status_code=401,
            detail="Geçersiz oturum. Tekrar giriş yapın."
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user:
        request.session.clear()

        raise HTTPException(
            status_code=401,
            detail="Oturum geçersiz. Tekrar giriş yapın."
        )

    return user


# Yalnızca yönetici hesaplarına izin ver
def require_admin(
    user: User = Depends(get_current_user)
):
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Bu işlem için yönetici yetkisi gereklidir."
        )

    return user

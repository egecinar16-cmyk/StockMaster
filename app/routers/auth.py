
from fastapi import APIRouter, Depends, Form, HTTPException, Request
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.models.user import User
from app.core.security import hash_password, verify_password


router = APIRouter(prefix="/auth", tags=["Authentication"])


# Yeni kullanıcı kaydı
@router.post("/register")
def register(
    username: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db)
):
    username = username.strip()
    email = email.strip().lower()

    if len(username) < 3:
        raise HTTPException(
            status_code=400,
            detail="Kullanıcı adı en az 3 karakter olmalıdır."
        )

    if not email or "@" not in email:
        raise HTTPException(
            status_code=400,
            detail="Geçerli bir e-posta adresi girilmelidir."
        )

    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Şifre en az 8 karakter olmalıdır."
        )

    existing_user = db.query(User).filter(
        (User.username == username) |
        (User.email == email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Bu kullanıcı adı veya e-posta zaten kayıtlı."
        )

    user = User(
        username=username,
        email=email,
        hashed_password=hash_password(password),
        role="user"
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Bu kullanıcı adı veya e-posta zaten kayıtlı."
        )

    return {
        "message": "Kullanıcı başarıyla kaydedildi!",
        "username": user.username
    }


# Kullanıcı girişi
@router.post("/login")
def login(
    request: Request,
    username: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db)
):
    username = username.strip()

    user = db.query(User).filter(
        User.username == username
    ).first()

    if not user or not verify_password(
        password,
        user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Kullanıcı adı veya şifre hatalı."
        )

    # Eski oturumu temizle ve yeni oturum oluştur
    request.session.clear()
    request.session["user_id"] = user.id
    request.session["username"] = user.username

    return {
        "message": "Giriş başarılı!",
        "username": user.username,
        "role": user.role
    }


# Oturumdaki kullanıcıyı kontrol et
@router.get("/me")
def get_current_session_user(
    request: Request,
    db: Session = Depends(get_db)
):
    user_id = request.session.get("user_id")

    if user_id is None:
        raise HTTPException(
            status_code=401,
            detail="Oturum açılmamış."
        )

    # Oturumdaki ID'nin geçerli bir tam sayı olduğunu kontrol et
    try:
        user_id = int(user_id)
    except (TypeError, ValueError):
        request.session.clear()
        raise HTTPException(
            status_code=401,
            detail="Oturum bilgisi geçersiz. Yeniden giriş yapmalısın."
        )

    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user:
        request.session.clear()
        raise HTTPException(
            status_code=401,
            detail="Kullanıcı bulunamadı. Yeniden giriş yapmalısın."
        )

    return {
        "id": user.id,
        "username": user.username,
        "role": user.role
    }


# Kullanıcı çıkışı
@router.post("/logout")
def logout(request: Request):
    request.session.clear()

    return {
        "message": "Başarıyla çıkış yapıldı."
    }

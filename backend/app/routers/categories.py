from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_user
from app.models import Category, User
from app.schemas import CategoryCreate, CategoryOut

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryOut])
def list_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CategoryOut]:
    rows = list(
        db.scalars(
            select(Category)
            .where(Category.user_id == current_user.id)
            .order_by(Category.kind.asc(), Category.name.asc())
        ).all()
    )
    return [CategoryOut.model_validate(c) for c in rows]


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CategoryOut:
    existing = db.scalar(
        select(Category).where(
            Category.user_id == current_user.id,
            Category.name == payload.name.strip(),
            Category.kind == payload.kind.value,
        )
    )
    if existing:
        raise HTTPException(status_code=409, detail="이미 존재하는 카테고리입니다.")

    cat = Category(
        user_id=current_user.id,
        name=payload.name.strip(),
        kind=payload.kind.value,
        color=payload.color,
    )
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return CategoryOut.model_validate(cat)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    cat = db.scalar(
        select(Category).where(Category.id == category_id, Category.user_id == current_user.id)
    )
    if not cat:
        raise HTTPException(status_code=404, detail="카테고리를 찾을 수 없습니다.")
    db.delete(cat)
    db.commit()

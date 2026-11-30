from sqlalchemy.orm import Session
from app.models import Category, CategoryKind

DEFAULT_CATEGORIES: list[tuple[str, str, str]] = [
    # 지출
    ("식비", CategoryKind.EXPENSE.value, "#F59F00"),
    ("카페·간식", CategoryKind.EXPENSE.value, "#E8590C"),
    ("주거·공과금", CategoryKind.EXPENSE.value, "#6B7684"),
    ("교통·차량", CategoryKind.EXPENSE.value, "#3182F6"),
    ("생활·쇼핑", CategoryKind.EXPENSE.value, "#7A5AF8"),
    ("의료·건강", CategoryKind.EXPENSE.value, "#00B27A"),
    ("문화·구독", CategoryKind.EXPENSE.value, "#EC4899"),
    ("기타 지출", CategoryKind.EXPENSE.value, "#8B95A1"),
    # 수입
    ("급여", CategoryKind.INCOME.value, "#00B27A"),
    ("이자·배당", CategoryKind.INCOME.value, "#3182F6"),
    ("부수입", CategoryKind.INCOME.value, "#12B886"),
    # 투자 / 저축
    ("ISA·주식 투자", CategoryKind.INVESTMENT.value, "#F04452"),
    ("파킹·저축", CategoryKind.SAVINGS.value, "#00B27A"),
]


def seed_default_categories(db: Session, user_id: str) -> None:
    for name, kind, color in DEFAULT_CATEGORIES:
        db.add(Category(user_id=user_id, name=name, kind=kind, color=color))
    db.flush()

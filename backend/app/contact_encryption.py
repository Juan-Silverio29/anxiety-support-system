from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken

from .config import get_settings


@lru_cache()
def _cipher() -> Fernet:
    key = get_settings().CONTACTS_ENCRYPTION_KEY.encode("ascii")
    try:
        return Fernet(key)
    except (TypeError, ValueError) as error:
        raise RuntimeError("CONTACTS_ENCRYPTION_KEY must be a valid Fernet key") from error


def encrypt_contact_value(value: str) -> str:
    return _cipher().encrypt(value.encode("utf-8")).decode("ascii")


def decrypt_contact_value(value: str) -> str:
    try:
        return _cipher().decrypt(value.encode("ascii")).decode("utf-8")
    except (InvalidToken, UnicodeDecodeError, ValueError) as error:
        raise RuntimeError(
            "Could not decrypt trusted contact data; verify the encryption key"
        ) from error

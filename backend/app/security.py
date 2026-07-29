"""Encryption utilities for Loomspace API key storage.

Provides Fernet encryption backed by PBKDF2-derived keys with random salt.
The salt is stored in the database alongside other reserved metadata.

Old data encrypted with the previous SHA256-only derivation cannot be
decrypted after migration - users will need to re-save any affected API
keys. This is an acceptable trade-off because the old method was
cryptographically weak (no salt, short effective key space).
"""

import asyncio
import logging

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

from app.config import settings
from app.database import AsyncSessionLocal
from app.persistence import (
    ENCRYPTION_SALT_ROW_ID,
    generate_salt,
    load_encryption_salt,
    save_encryption_salt,
)

logger = logging.getLogger(__name__)

# PBKDF2 parameters following NIST recommendations.
# 100_000 iterations with 32-byte output gives a strong key derivation
# while keeping latency acceptable (~100ms on modern hardware).
_KDF_ITERATIONS = 100_000
_KDF_LENGTH = 32  # 256-bit key (Fernet AES-256)


def _derive_key(salt_bytes: bytes) -> bytes:
    """Derive a 256-bit AES key using PBKDF2-HMAC-SHA256."""
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=_KDF_LENGTH,
        salt=salt_bytes,
        iterations=_KDF_ITERATIONS,
    )
    return kdf.derive(settings.data_secret.encode())


def _build_fernet(salt_bytes: bytes) -> Fernet:
    """Build a Fernet instance from a PBKDF2-derived key."""
    key = _derive_key(salt_bytes)
    # Fernet expects a 32-byte key URL-safe base64-encoded.
    # Our 32-byte raw key can be used directly as Fernet format.
    return Fernet(key)


async def _ensure_salt(db: AsyncSessionLocal) -> str:
    """Ensure an encryption salt exists in the database.

    Returns the hex-encoded salt string (or raises on failure).
    """
    salt_str = await load_encryption_salt(db)
    if salt_str is None:
        salt_str = generate_salt()
        await save_encryption_salt(salt_str, db)
        await db.commit()
    return salt_str


def encrypt_api_key(plaintext: str) -> str:
    """Encrypt an API key using a PBKDF2-derived Fernet key.

    If the salt has not been persisted yet, generates and persists one
    before encrypting.
    """

    async def _encrypt() -> str:
        async with AsyncSessionLocal() as db:
            salt_str = await _ensure_salt(db)
            salt_bytes = bytes.fromhex(salt_str)
            return _build_fernet(salt_bytes).encrypt(plaintext.encode()).decode()

    return asyncio.run(_encrypt())


def decrypt_api_key(token: str) -> str:
    """Decrypt an API key using a PBKDF2-derived Fernet key."""

    async def _decrypt() -> str:
        async with AsyncSessionLocal() as db:
            salt_str = await load_encryption_salt(db)
            if salt_str is None:
                # Salt not yet persisted - this shouldn't happen in production
                # after migration, but handle gracefully.
                raise ValueError(
                    "Encryption salt not found. "
                    "Contact the administrator to reset the encryption key."
                )

            salt_bytes = bytes.fromhex(salt_str)
            return _build_fernet(salt_bytes).decrypt(token.encode()).decode()

    return asyncio.run(_decrypt())

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import auth, database, models, schemas
from ..contact_encryption import decrypt_contact_value, encrypt_contact_value

router = APIRouter(prefix="/api/trusted-contacts", tags=["contactos de confianza"])


def _to_response(contact: models.TrustedContact) -> schemas.TrustedContactResponse:
    return schemas.TrustedContactResponse(
        id=contact.id,
        slot=contact.slot,
        name=decrypt_contact_value(contact.name_ciphertext),
        relationship=decrypt_contact_value(contact.relationship_ciphertext),
        phone=decrypt_contact_value(contact.phone_ciphertext),
        note=decrypt_contact_value(contact.note_ciphertext),
        created_at=contact.created_at,
    )


@router.get("/", response_model=list[schemas.TrustedContactResponse])
def list_trusted_contacts(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    contacts = (
        db.query(models.TrustedContact)
        .filter(models.TrustedContact.user_id == current_user.id)
        .order_by(models.TrustedContact.slot)
        .all()
    )
    return [_to_response(contact) for contact in contacts]


@router.post(
    "/",
    response_model=schemas.TrustedContactResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_trusted_contact(
    contact_data: schemas.TrustedContactWrite,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    used_slots = {
        row[0]
        for row in db.query(models.TrustedContact.slot)
        .filter(models.TrustedContact.user_id == current_user.id)
        .all()
    }
    available_slot = next((slot for slot in range(1, 4) if slot not in used_slots), None)
    if available_slot is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya tienes tres contactos guardados. Elimina uno antes de agregar otro.",
        )

    contact = models.TrustedContact(
        user_id=current_user.id,
        slot=available_slot,
        name_ciphertext=encrypt_contact_value(contact_data.name),
        relationship_ciphertext=encrypt_contact_value(contact_data.relationship),
        phone_ciphertext=encrypt_contact_value(contact_data.phone),
        note_ciphertext=encrypt_contact_value(contact_data.note),
    )
    db.add(contact)
    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se pudo reservar el espacio para este contacto. Actualiza la lista e inténtalo de nuevo.",
        ) from error
    db.refresh(contact)
    return _to_response(contact)


@router.put("/{contact_id}", response_model=schemas.TrustedContactResponse)
def update_trusted_contact(
    contact_id: UUID,
    contact_data: schemas.TrustedContactWrite,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    contact = (
        db.query(models.TrustedContact)
        .filter(
            models.TrustedContact.id == contact_id,
            models.TrustedContact.user_id == current_user.id,
        )
        .first()
    )
    if contact is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contacto no encontrado")

    contact.name_ciphertext = encrypt_contact_value(contact_data.name)
    contact.relationship_ciphertext = encrypt_contact_value(contact_data.relationship)
    contact.phone_ciphertext = encrypt_contact_value(contact_data.phone)
    contact.note_ciphertext = encrypt_contact_value(contact_data.note)
    db.commit()
    db.refresh(contact)
    return _to_response(contact)


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_trusted_contact(
    contact_id: UUID,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    contact = (
        db.query(models.TrustedContact)
        .filter(
            models.TrustedContact.id == contact_id,
            models.TrustedContact.user_id == current_user.id,
        )
        .first()
    )
    if contact is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contacto no encontrado")

    db.delete(contact)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

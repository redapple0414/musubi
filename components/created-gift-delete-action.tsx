'use client';
import { useEffect, useRef, useState } from 'react';
import { Ellipsis, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';
import '@/app/created-gift-delete.css';
import '@/app/received-gift-actions.css';
import { createdGiftCopy } from '@/lib/created-gift-copy';
import { deleteCreatedGift } from '@/lib/created-gift-delete';
import type { CreatedGiftEntry } from '@/lib/created-gifts';
import { collectionKey } from '@/lib/keepsakes';
import type { Locale } from '@/lib/i18n';

export default function CreatedGiftDeleteAction({
  entry,
  locale,
  onDeleted,
}: {
  entry: CreatedGiftEntry;
  locale: Locale;
  onDeleted: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const owner = useRef(collectionKey());
  const cancelButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const hadConfirmation = useRef(false);
  const t = createdGiftCopy[locale];

  useEffect(() => {
    if (confirm) cancelButton.current?.focus();
    else if (hadConfirmation.current) menuButton.current?.focus();
    hadConfirmation.current = confirm;
  }, [confirm]);

  async function remove() {
    if (busy.current) return;
    busy.current = true;
    setDeleting(true);
    setFailed(false);
    try {
      if (collectionKey() !== owner.current)
        throw new Error('collectionChanged');
      await deleteCreatedGift(entry);
      if (collectionKey() === owner.current) onDeleted();
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setDeleting(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={menuButton}
          className="received-gift-menu-trigger created-gift-menu-trigger"
          aria-label={t.menu}
          title={t.menu}
          disabled={deleting}
        >
          <Ellipsis size={21} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="compact-navigation-menu received-gift-menu"
          align="end"
        >
          <DropdownMenuItem
            className="compact-menu-item"
            onClick={() => {
              setFailed(false);
              setConfirm(true);
            }}
          >
            <Trash2 size={17} aria-hidden="true" />
            <span>{t.delete}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={confirm}
        onOpenChange={(open) => {
          if (busy.current) return;
          setConfirm(open);
          if (!open) setFailed(false);
        }}
      >
        <DialogContent
          className="keepsake-dialog received-removal-dialog"
          showCloseButton={false}
          initialFocus={cancelButton}
        >
          <DialogTitle>{t.confirmRemoval}</DialogTitle>
          <DialogDescription>{t.confirmDelete}</DialogDescription>
          <div className="received-removal-buttons">
            <button
              ref={cancelButton}
              className="ghost"
              type="button"
              disabled={deleting}
              onClick={() => {
                if (busy.current) return;
                setConfirm(false);
                setFailed(false);
              }}
            >
              {t.cancel}
            </button>
            <button
              className="primary"
              type="button"
              disabled={deleting}
              onClick={() => void remove()}
            >
              {deleting ? t.deleting : t.delete}
            </button>
          </div>
          {failed && (
            <p role="alert" className="inline-error">
              {t.deleteError}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

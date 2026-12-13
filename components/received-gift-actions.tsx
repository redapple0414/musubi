'use client';

import '@/app/received-gift-actions.css';
import { useRef, useState } from 'react';
import { Ellipsis, Trash2 } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { receivedRemovalCopy } from '@/lib/received-removal-copy';
import { removeReceivedGift } from '@/lib/received-gift-removal';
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

/** This action is mounted only for /received/[id], not an auto-receiving share link. */
export default function ReceivedGiftActions({
  id,
  locale,
  onRemoved,
}: {
  id: string;
  locale: Locale;
  onRemoved: () => void;
}) {
  const t = receivedRemovalCopy[locale];
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const removing = useRef(false);

  async function remove() {
    if (removing.current) return;
    removing.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await removeReceivedGift(id);
      onRemoved();
    } catch {
      removing.current = false;
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="received-gift-menu-trigger"
          aria-label={t.menu}
          title={t.menu}
          disabled={busy}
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
            <span>{t.remove}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog
        open={confirm}
        onOpenChange={(open) => {
          if (!busy) setConfirm(open);
        }}
      >
        <DialogContent
          className="keepsake-dialog received-removal-dialog"
          showCloseButton={false}
        >
          <DialogTitle>{t.confirm}</DialogTitle>
          <DialogDescription>{t.description}</DialogDescription>
          <div className="received-removal-buttons">
            <button
              className="ghost"
              type="button"
              disabled={busy}
              onClick={() => setConfirm(false)}
            >
              {t.cancel}
            </button>
            <button
              className="primary"
              type="button"
              disabled={busy}
              onClick={() => void remove()}
            >
              {busy ? t.removing : t.remove}
            </button>
          </div>
          {failed && (
            <p className="inline-error" role="alert">
              {t.failed}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

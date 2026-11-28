import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import clsx from 'clsx';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
}

export function Modal({ open, onClose, title, description, children, footer, width = 'md', icon }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-[#17172B]/35 backdrop-blur-[3px] animate-fadeIn"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={clsx(
          'relative z-10 max-h-[90vh] w-full overflow-hidden rounded-3xl bg-white shadow-float animate-popIn',
          width === 'sm' && 'max-w-[420px]',
          width === 'md' && 'max-w-[540px]',
          width === 'lg' && 'max-w-[700px]',
        )}
      >
        {(title || icon) && (
          <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
            <div className="flex items-start gap-3">
              {icon && (
                <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl bg-app text-accent">
                  {icon}
                </span>
              )}
              <div>
                {title && <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>}
                {description && <p className="mt-1 text-[13px] leading-5 text-ink-muted">{description}</p>}
              </div>
            </div>
            <button type="button" onClick={onClose} className="icon-btn -mr-1 -mt-1" aria-label="Close dialog">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="thin-scroll max-h-[calc(90vh-80px)] overflow-y-auto px-6 pb-6 pt-3">{children}</div>
        {footer && <div className="border-t border-line bg-panel/60 px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

import * as Dialog from '@radix-ui/react-dialog';
import { Button } from './Button';
import { GlassSurface } from './ui/Glass';
import './Modal.css';

export function Modal({
  isOpen,
  onClose,
  title,
  wide = false,
  xwide = false,
  refract = true,
  footer = null,
  children,
}) {
  return (
    <Dialog.Root open={Boolean(isOpen)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="sp-modal-backdrop">
          <Dialog.Content asChild aria-describedby={undefined}>
            <GlassSurface
              level="dense"
              refract={refract}
              className={`sp-modal ${wide ? 'sp-modal--wide' : ''} ${xwide ? 'sp-modal--xwide' : ''}`}
            >
              <div className="sp-modal__header">
                <Dialog.Title className="sp-modal__title">{title}</Dialog.Title>
                <Dialog.Close asChild>
                  <Button variant="ghost" size="sm" aria-label="Close dialog">
                    Close
                  </Button>
                </Dialog.Close>
              </div>
              <div>{children}</div>
              {footer && <div className="sp-modal__footer">{footer}</div>}
            </GlassSurface>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

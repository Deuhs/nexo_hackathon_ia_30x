import type { ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function Panel({ title, description, children, open, onClose }: {
  title: string; description: string; children?: ReactNode; open: boolean; onClose: () => void
}) {
  const reduced = useReducedMotion()
  const shift = window.matchMedia('(max-width: 767px)').matches ? 12 : 16
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <AnimatePresence>
        {open && <Dialog.Portal keepMounted>
          <Dialog.Backdrop className="overlay" />
          <Dialog.Popup
            className="sheet"
            render={<motion.div
              initial={reduced ? false : { x: shift, opacity: 0 }}
              animate={{ x: 0, opacity: 1, transition: { duration: reduced ? 0 : 0.22, ease: [0.23, 1, 0.32, 1] } }}
              exit={{ x: reduced ? 0 : shift, opacity: 0, transition: { duration: reduced ? 0 : 0.16, ease: [0.4, 0, 1, 1] } }}
            />}
          >
            <div className="section-heading"><Dialog.Title>{title}</Dialog.Title>
              <Dialog.Close render={<Button variant="ghost" size="icon" aria-label="Cerrar panel" />}><X aria-hidden="true" /></Dialog.Close>
            </div>
            <Dialog.Description>{description}</Dialog.Description>
            {children}
          </Dialog.Popup>
        </Dialog.Portal>}
      </AnimatePresence>
    </Dialog.Root>
  )
}

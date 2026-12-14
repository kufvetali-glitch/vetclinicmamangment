"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

/** For data-entry dialogs: closing only through the X / Cancel buttons, and only after the user confirms. */
type CloseGuard = { ask: boolean; setAsk: (v: boolean) => void; close: () => void }
const CloseGuardCtx = React.createContext<CloseGuard | null>(null)

function Dialog({
  guarded = false,
  onOpenChange,
  ...props
}: DialogPrimitive.Root.Props & { guarded?: boolean }) {
  const [ask, setAsk] = React.useState(false)
  const lastDetails = React.useRef<DialogPrimitive.Root.ChangeEventDetails | null>(null)
  if (!guarded) {
    return <DialogPrimitive.Root data-slot="dialog" onOpenChange={onOpenChange} {...props} />
  }
  const guard: CloseGuard = {
    ask,
    setAsk,
    close: () => {
      setAsk(false)
      onOpenChange?.(false, lastDetails.current as DialogPrimitive.Root.ChangeEventDetails)
    },
  }
  return (
    <CloseGuardCtx.Provider value={guard}>
      <DialogPrimitive.Root
        data-slot="dialog"
        disablePointerDismissal
        onOpenChange={(open, details) => {
          if (open) return onOpenChange?.(open, details)
          // Clicks outside, Esc and focus leaving never close an entry form; the X asks first.
          if (details.reason !== "close-press") return details.cancel()
          details.cancel()
          lastDetails.current = details
          setAsk(true)
        }}
        {...props}
      />
    </CloseGuardCtx.Provider>
  )
}

/** Cancel button for a guarded dialog: asks before closing (falls back to onClick elsewhere). */
function DialogCancelButton({ onClick, ...props }: React.ComponentProps<typeof Button>) {
  const guard = React.useContext(CloseGuardCtx)
  return <Button variant="outline" {...props} onClick={(e) => (guard ? guard.setAsk(true) : onClick?.(e))} />
}

function ConfirmClose() {
  const guard = React.useContext(CloseGuardCtx)
  if (!guard) return null
  return (
    <DialogPrimitive.Root open={guard.ask} onOpenChange={(o) => !o && guard.setAsk(false)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-[60] bg-black/30" />
        <DialogPrimitive.Popup
          data-testid="confirm-close"
          className="fixed top-1/2 left-1/2 z-[60] grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-3 rounded-xl bg-popover p-5 text-sm shadow-xl ring-1 ring-foreground/10 outline-none sm:max-w-sm"
        >
          <DialogPrimitive.Title className="font-heading text-base font-semibold">إغلاق النافذة؟</DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-muted-foreground">
            البيانات التي أدخلتها ولم تحفظها ستُفقد.
          </DialogPrimitive.Description>
          <div className="mt-1 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => guard.setAsk(false)} data-testid="confirm-close-stay">متابعة الإدخال</Button>
            <Button variant="destructive" onClick={guard.close} data-testid="confirm-close-yes">نعم، أغلق</Button>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className
        )}
        {...props}
      >
        {children}
        <ConfirmClose />
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-2 end-2"
                size="icon-sm"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">إغلاق</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "font-heading text-base leading-none font-medium",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogCancelButton,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
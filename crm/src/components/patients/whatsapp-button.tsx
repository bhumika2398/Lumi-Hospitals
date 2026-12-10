"use client"

import { useState } from "react"
import { toast } from "sonner"
import { MessageCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { logMessage } from "@/actions/crm"

/** wa.me needs the country code; 10-digit numbers are Indian mobiles. */
function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "")
  return digits.length === 10 ? `91${digits}` : digits
}

export function WhatsAppButton({ patientId, name, phone }: { patientId: string; name: string; phone: string }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(`Hello ${name}, this is Lumi Hospital. `)
  const number = waNumber(phone)
  if (number.length < 11) return null
  const href = `https://wa.me/${number}?text=${encodeURIComponent(text.trim())}`

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button size="sm" variant="outline" className="gap-1.5 border-green-600/40 text-green-700 hover:bg-green-50 dark:text-green-400">
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>WhatsApp {name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="wa-text">Message to +{number}</Label>
          <Textarea id="wa-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="text-xs text-muted-foreground">WhatsApp opens with this message typed in. Press send there.</p>
        </div>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-green-700 px-4 text-sm font-medium text-white hover:bg-green-800"
          onClick={() => {
            setOpen(false)
            logMessage(patientId, { channel: "WHATSAPP", body: text.trim() || "Opened WhatsApp chat" }).catch(() => toast.error("Could not save to the message log"))
          }}
        >
          <MessageCircle className="h-4 w-4" /> Open WhatsApp
        </a>
      </DialogContent>
    </Dialog>
  )
}

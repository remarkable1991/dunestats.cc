import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { QUICK_CHATS, JOIN_PROMPT_CODES, consumeSelfLeft, isRemoval } from "@/lib/lfg-quick-chats";

export function JoinPromptDialog({ open, onOpenChange, lobbyId, displayId, password, senderName }: {
  open: boolean; onOpenChange: (o: boolean) => void; lobbyId: number; displayId: string; password: string | null; senderName: string;
}) {
  const [busy, setBusy] = useState(false);
  const send = async (code: string, label: string) => {
    setBusy(true);
    const { error } = await supabase.from("lobby_quick_chats").insert({ lobby_id: lobbyId, sender_name: senderName, message_code: code });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Sent: ${label}`);
    onOpenChange(false);
  };
  const options = JOIN_PROMPT_CODES.map((c) => QUICK_CHATS.find((q) => q.code === c)!);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You're in lobby #{displayId}</DialogTitle>
          <DialogDescription>Let the table know you're coming. Open Dune: Imperium and join the host's room. If you can't see it in the in-game list yet, the host may not have opened it — just ask.</DialogDescription>
        </DialogHeader>
        {password && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-2 text-sm">
            <span>Password: <span className="font-mono font-semibold">{password}</span></span>
            <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard.writeText(password); toast.success("Password copied"); }}><Copy className="size-4" /> Copy</Button>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((q) => (
            <Button key={q.code} variant="outline" disabled={busy} className="h-auto justify-start whitespace-normal text-left" onClick={() => void send(q.code, q.label)}>
              <span className="mr-1">{q.emoji}</span>{q.label}
            </Button>
          ))}
        </div>
        <DialogFooter><Button variant="ghost" onClick={() => onOpenChange(false)}>Close</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Shows a notice when the current user loses their seat without leaving themselves. */
export function RemovedNotice({ lobbyId, displayId, seated, status, who }: { lobbyId: number; displayId: string; seated: boolean; status: string | null | undefined; who: string | null }) {
  const prev = useRef<boolean | null>(null);
  const prevWho = useRef<string | null>(who);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (prevWho.current !== who) { prevWho.current = who; prev.current = who ? seated : null; return; }
    if (!who) { prev.current = null; return; }
    if (prev.current === true && !seated) {
      const leftSelf = consumeSelfLeft(lobbyId);
      if (isRemoval(prev.current, seated, status, leftSelf)) setOpen(true);
    }
    prev.current = seated;
  }, [seated, status, who, lobbyId]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>You were removed from lobby #{displayId}</DialogTitle>
          <DialogDescription>Hosts usually free up a seat when a player hasn't joined the in-game room or hasn't said they're on their way.</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">Tip: next time, tap <strong>🚀 On my way</strong> right after joining. If you can't find the room in the game, tap <strong>❓ Can't find the room</strong> so the host knows to open it or share the name.</p>
        <DialogFooter><Button onClick={() => setOpen(false)}>Got it</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { proposeLeagueVoid } from "@/lib/league-void.functions";
import { VOID_PREFILL } from "@/lib/league-void";

type Props = {
  matchId?: string | null;
  lobbyId?: string | number | null;
  label?: string;
  onReported?: () => void;
  /** Set for results linked to a League lobby: the dialog first asks about voiding. */
  voidTarget?: { lobbyId: number; gameId: string } | null;
  /** Text the free-text reason starts with (ordinary report flow). */
  prefillReason?: string;
};

export function ReportIssueDialog({ matchId, lobbyId, label = "⚑ Report issue", onReported, voidTarget, prefillReason }: Props) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(matchId ?? "");
  const [lobby, setLobby] = useState(lobbyId != null ? String(lobbyId) : "");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"ask" | "void" | "issue">(voidTarget ? "ask" : "issue");
  const propose = useServerFn(proposeLeagueVoid);
  const qc = useQueryClient();

  const onOpenChange = (o: boolean) => {
    setOpen(o);
    if (o) { setStep(voidTarget ? "ask" : "issue"); setReason(voidTarget ? "" : (prefillReason ?? "")); }
  };

  const submit = async () => {
    if (step === "void" && voidTarget) {
      if (reason.trim().length <= VOID_PREFILL.trim().length) return toast.error("Please finish the sentence with your reason");
      setBusy(true);
      try {
        await propose({ data: { lobbyId: voidTarget.lobbyId, gameId: voidTarget.gameId, reason: reason.trim() } });
        toast.success("Void suggested — the other players are asked to vote.");
        void qc.invalidateQueries({ queryKey: ["league-void", voidTarget.lobbyId] });
        setOpen(false);
        onReported?.();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not send your suggestion");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!code.trim() && !lobby.trim()) return toast.error("Enter a Match ID or Lobby #");
    if (reason.trim().length < 3) return toast.error("Please describe the issue");
    setBusy(true);
    const { data, error } = await supabase.rpc("submit_match_report", {
      p_public_match_id: code.trim() || undefined,
      p_lobby_id: lobby.trim() || undefined,
      p_reason: reason.trim(),
    });
    setBusy(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (error || res?.ok === false) {
      toast.error(error?.message ?? res?.error ?? "Could not send report");
      return;
    }
    toast.success("Thanks — moderators have been notified.");
    setReason("");
    setOpen(false);
    onReported?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs">{label}</Button>
      </DialogTrigger>
      <DialogContent>
        {step === "ask" ? (
          <>
            <DialogHeader>
              <DialogTitle>Suggest voiding this League result?</DialogTitle>
              <DialogDescription>Do you want to suggest voiding this game result as a League game? The other players will be asked to agree or disagree.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setStep("issue")}>No, report something else</Button>
              <Button onClick={() => { setReason(VOID_PREFILL); setStep("void"); }}>Yes, suggest voiding</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{step === "void" ? "Suggest voiding this result" : "Report an issue"}</DialogTitle>
              <DialogDescription>{step === "void" ? "Explain why. Players' votes are shown on the match and lobby pages; nothing changes automatically." : "Tell moderators what looks wrong. They'll follow up on Discord."}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3">
              {step === "issue" && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 text-xs">Match ID
                    <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="STORM-BASIN-1234" />
                  </label>
                  <label className="grid gap-1 text-xs">Lobby #
                    <Input value={lobby} onChange={(e) => setLobby(e.target.value)} placeholder="444" />
                  </label>
                </div>
              )}
              <label className="grid gap-1 text-xs">{step === "void" ? "Why should it be voided?" : "What's wrong?"}
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} rows={4}
                  placeholder="e.g. wrong leaders, wrong score, game never reported" />
              </label>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={submit} disabled={busy}>{busy ? "Sending…" : step === "void" ? "Suggest void" : "Send report"}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

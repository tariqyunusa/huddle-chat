import { useEffect, useState } from "react";
import { getMe, updateAvatar } from "./api";
import ProfileAvatarPicker from "./ProfileAvatarPicker";
import { useToast } from "./Toast";

export default function AccountSettings({ onAvatarChange }: { onAvatarChange: (url: string | null) => void }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const showToast = useToast();

  useEffect(() => {
    let cancelled = false;
    getMe().then((me) => {
      if (!cancelled) { setSaved(me.avatar_url); setPhoto(me.avatar_url); setName(me.display_name); }
    }).catch(() => { if (!cancelled) showToast("error", "Couldn't load your profile."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function save() {
    setBusy(true);
    try {
      const me = await updateAvatar(photo);
      setSaved(me.avatar_url);
      setPhoto(me.avatar_url);
      onAvatarChange(me.avatar_url);
      showToast("success", "Profile photo updated.");
    } catch { showToast("error", "Couldn't save your profile photo."); }
    finally { setBusy(false); }
  }

  if (loading) return <p className="text-sm text-stone-500">Loading profile…</p>;
  return <div className="space-y-4">
    <div className="flex items-center gap-4">
      <ProfileAvatarPicker value={photo} onChange={setPhoto} onBusyChange={setProcessing} />
      <div><p className="font-medium">{name}</p><p className="text-sm text-stone-500">Add or change your profile photo.</p></div>
    </div>
    <button type="button" disabled={busy || processing || photo === saved} onClick={() => void save()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Saving…" : "Save photo"}</button>
  </div>;
}

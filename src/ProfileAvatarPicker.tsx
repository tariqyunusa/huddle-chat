import { useRef, useState } from "react";
import { Camera, UserRound, X } from "lucide-react";
import { useToast } from "./Toast";
import { avatarImageUrl } from "./api";

export default function ProfileAvatarPicker({ value, onChange, onBusyChange }: {
  value: string | null;
  onChange: (value: string | null) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const showToast = useToast();

  async function chooseFile(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      showToast("error", "Choose an image smaller than 5 MB.");
      return;
    }
    setBusy(true);
    onBusyChange?.(true);
    try {
      const image = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 256;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image unavailable");
        const side = Math.min(image.width, image.height);
        context.fillStyle = "#fff";
        context.fillRect(0, 0, 256, 256);
        context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
        onChange(canvas.toDataURL("image/jpeg", 0.85));
      } finally { image.close(); }
    } catch {
      showToast("error", "Couldn't open that image. Try another photo.");
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return <div className="relative inline-flex">
    <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} aria-label={value ? "Change profile photo" : "Add profile photo"} className="flex size-20 items-center justify-center overflow-hidden rounded-full bg-stone-200 text-stone-500 hover:ring-4 hover:ring-blue-100 dark:bg-stone-800">
      {value ? <img src={avatarImageUrl(value)} alt="Profile photo" className="size-full object-cover" /> : <UserRound size={30} strokeWidth={1.6} />}
    </button>
    <input ref={inputRef} type="file" accept="image/*" className="sr-only" aria-label="Choose a profile photo" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void chooseFile(file); }} />
    {value ? <button type="button" onClick={() => onChange(null)} aria-label="Remove profile photo" className="absolute -right-1 -top-1 rounded-full bg-white p-1.5 text-stone-600 shadow dark:bg-stone-700 dark:text-stone-100"><X size={14} /></button> : <span className="pointer-events-none absolute bottom-0 right-0 rounded-full bg-blue-600 p-1.5 text-white"><Camera size={14} /></span>}
  </div>;
}

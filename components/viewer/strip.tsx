import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, ImagePlus } from "lucide-react";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { IconButton } from "@/components/ui/icon-button";
import { photoUrl, RequestError } from "@/lib/client/workouts";
import { attachPhoto, type Selection } from "./attachment";
import type { Post } from "@/lib/domain/posts";
import { viewerPeople } from "./story";
import styles from "./viewer.module.css";

type Props = { post: Post; active?: string; choose: (photo: string) => void };

export function Strip({ post, active, choose }: Props) {
  const group = useGroup();
  const { me, id } = group;
  const { t } = useText();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<Selection>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const add = post.people.includes(me.id) && !post.photos.some(p => p.by === me.id);

  async function attach(once: boolean) {
    if (!selection || pending) return;
    setError(undefined);
    setPending(true);
    try {
      const result = await attachPhoto(id, post.id, selection, once, me.id);
      const photo = result.photos.find(p => p.by === me.id);
      if (photo) choose(photo.id);
      router.refresh();
      setSelection(undefined);
    } catch (cause) {
      setError(cause instanceof RequestError && cause.code === "wrong_account" ? t.post.wrongAccount : t.saveFailed);
    } finally {
      setPending(false);
    }
  }

  if (selection) return (
    <>
      {error && <span className={styles.error} role="alert">{error}</span>}
      <form className={styles.strip} onSubmit={event => {
        event.preventDefault();
        void attach(new FormData(event.currentTarget).has("once"));
      }}>
        <label><input type="checkbox" name="once" />{t.post.once}</label>
        <button type="submit" disabled={pending}>{t.save}</button>
        <button type="button" disabled={pending} onClick={() => { setError(undefined); setSelection(undefined); }}>{t.back}</button>
      </form>
    </>
  );

  if (!add && post.photos.length < 2) return null;
  return (
    <div className={styles.strip}>
      {post.photos.map(p => (
        <button key={p.id} type="button" aria-current={active === p.id} onClick={() => choose(p.id)}
          aria-label={t.post.photo(viewerPeople(group, [p.by])[0]?.name ?? "")}>
          {p.once ? <EyeOff size={22} strokeWidth={1.75} aria-hidden /> :
            <picture><img alt="" src={photoUrl(p.id)} /></picture>}
        </button>
      ))}
      {add && <>
        <input ref={input} type="file" accept="image/*" hidden onChange={e => {
          const file = e.target.files?.[0];
          if (file) setSelection({ file, owner: me.id });
        }} />
        <IconButton className={styles.add} label={t.post.add} icon={ImagePlus} onClick={() => input.current?.click()} />
      </>}
    </div>
  );
}

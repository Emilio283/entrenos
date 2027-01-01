import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EyeOff, ImagePlus } from "lucide-react";
import { useText } from "@/components/language";
import { useGroup } from "@/components/group/context";
import { IconButton } from "@/components/ui/icon-button";
import { joinWorkout, photoUrl } from "@/lib/client/workouts";
import { shrink } from "@/lib/client/image";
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
  const [file, setFile] = useState<File>();
  const [pending, setPending] = useState(false);
  const add = post.people.includes(me.id) && !post.photos.some(p => p.by === me.id);

  async function attach(once: boolean) {
    if (!file || pending) return;
    setPending(true);
    try {
      const result = await joinWorkout(id, post.id, await shrink(file), once);
      const photo = result.photos.find(p => p.by === me.id);
      if (photo) choose(photo.id);
      router.refresh();
      setFile(undefined);
    } catch {
      window.alert(t.saveFailed);
    } finally {
      setPending(false);
    }
  }

  if (!add && post.photos.length < 2) return null;
  if (file) return (
    <form className={styles.strip} onSubmit={event => {
      event.preventDefault();
      void attach(new FormData(event.currentTarget).has("once"));
    }}>
      <label><input type="checkbox" name="once" />{t.post.once}</label>
      <button type="submit" disabled={pending}>{t.save}</button>
      <button type="button" disabled={pending} onClick={() => setFile(undefined)}>{t.back}</button>
    </form>
  );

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
        <input ref={input} type="file" accept="image/*" hidden onChange={e => setFile(e.target.files?.[0])} />
        <IconButton className={styles.add} label={t.post.add} icon={ImagePlus} onClick={() => input.current?.click()} />
      </>}
    </div>
  );
}

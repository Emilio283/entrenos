import { Button } from "./button";
import styles from "./controls.module.css";

type Props = { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; large?: boolean };

export function Switch({ label, checked, onChange, disabled, large }: Props) {
  return (
    <Button kind="row" role="switch" aria-checked={checked} data-large={large || undefined} disabled={disabled} onClick={() => onChange(!checked)}>
      {label}<span aria-hidden className={styles.track} />
    </Button>
  );
}

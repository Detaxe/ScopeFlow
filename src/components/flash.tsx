import { NOTICES } from "@/lib/labels";
import styles from "./ui.module.css";

export function Flash({ notice }: { notice?: string }) {
  if (!notice || !(notice in NOTICES)) return null;
  return (
    <p className={styles.notice} role="status">
      {NOTICES[notice]}
    </p>
  );
}

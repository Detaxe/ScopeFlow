import Link from "next/link";
import { ClientForm } from "@/components/simple-forms";
import styles from "@/components/ui.module.css";

export default function NewClientPage() {
  return (
    <div>
      <p className={styles.back}><Link href="/app/clients">Все клиенты</Link></p>
      <h1 className={styles.title}>Новый клиент</h1>
      <p className={styles.lede}>Клиенту не нужен аккаунт. Почта нужна, только если вы хотите её хранить.</p>
      <ClientForm mode="create" />
    </div>
  );
}

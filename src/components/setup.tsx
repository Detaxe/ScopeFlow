import styles from "./ui.module.css";

export function Setup() {
  return (
    <div className={styles.stack}>
      <p>Регистрация и проекты не запускаются, пока не подключена база. Это не демонстрационный вход.</p>
      <p>В окружении нужны две публичные переменные. Service role не добавляйте: его нет в приложении.</p>
      <ul>
        <li>
          <code>NEXT_PUBLIC_SUPABASE_URL</code>
        </li>
        <li>
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
        </li>
      </ul>
      <p>В проекте Supabase выполните SQL из <code>supabase/migrations</code> по порядку имени файла.</p>
      <p>
        В Authentication включите вход по почте и паролю. Site URL — адрес сайта. В Redirect URLs добавьте{" "}
        <code>http://localhost:3000/auth/callback</code> и <code>https://ваш-домен/auth/callback</code>.
      </p>
      <p>Страницы описания работают и без этих данных.</p>
    </div>
  );
}

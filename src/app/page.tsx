import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing";
import { Proposal } from "@/components/Proposal";
import styles from "@/components/landing.module.css";

export const metadata: Metadata = {
  title: "Допзапросы и маржа фиксированных проектов",
  alternates: { canonical: "/" },
};

export default function HomePage() {
  return (
    <>
      <MarketingHeader />
      <main className={styles.main}>
        <h1 className={styles.statement}>Дополнительная работа остаётся в смете, а не в переписке</h1>
        <p className={styles.lead}>
          Для веб-студий, дизайн-студий и разработчиков на фиксированной стоимости. Исходный объём фиксируется.
          Дополнительная работа получает цену, срок и ответ клиента до того, как её начинают. Потом видно, как эти
          ответы меняют маржу проекта.
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/signup">
            Создать организацию
          </Link>
          <Link href="/guide">Как считается маржа</Link>
        </div>

        <figure className={styles.specimen}>
          <Proposal
            organization="Образец студии"
            project="Корпоративный сайт"
            version={1}
            title="Английская версия"
            description="Шесть страниц на английском по уже согласованной структуре. Копирайтинг не входит."
            amountMinor={3600000}
            waivedMinor={0}
            currency="RUB"
            hours={12}
            days={8}
            scheduleNote=""
            comment="Нужен ответ до начала вёрстки."
            complimentary={false}
            baseline={null}
          />
          <figcaption className={styles.caption}>
            Образец документа, который видит клиент. Цифры в нём — поля образца, не результат чужого проекта.
          </figcaption>
        </figure>

        <section className={styles.section}>
          <h2>Путь запроса</h2>
          <ol className={styles.steps}>
            <li>Фиксируется исходный объём: что входит, что не входит, сколько раундов правок и какая сумма. Эта версия больше не редактируется.</li>
            <li>Дополнительная работа сохраняется черновиком, затем уходит клиенту отдельной версией. После отправки цену этой версии не меняют. Другие условия — новая версия и новое подтверждение.</li>
            <li>Согласованная сумма входит в выручку. Сумма, которая ещё ждёт ответа, остаётся прогнозом. Бесплатная работа не притворяется выручкой: видна невыставленная сумма.</li>
          </ol>
        </section>

        <section className={styles.section}>
          <h2>Факт и прогноз не складываются</h2>
          <div className={styles.scroll} tabIndex={0}>
            <table className={styles.table}>
              <caption className={styles.caption}>Куда попадает каждая сумма</caption>
              <thead>
                <tr>
                  <th>Запись</th>
                  <th>Куда входит</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Исходная сумма после фиксации</td>
                  <td>Согласованная выручка</td>
                </tr>
                <tr>
                  <td>Запрос согласован или сделан</td>
                  <td>Согласованная выручка</td>
                </tr>
                <tr>
                  <td>Запрос ждёт ответа</td>
                  <td>Только прогноз</td>
                </tr>
                <tr>
                  <td>Запрос отклонён</td>
                  <td>Не упущенная выручка: работу не взяли</td>
                </tr>
                <tr>
                  <td>Бесплатная работа</td>
                  <td>Невыставленная сумма. Из маржи второй раз не вычитается</td>
                </tr>
                <tr>
                  <td>Маржа</td>
                  <td>Только если исходный объём зафиксирован и у каждой записи времени есть внутренняя ставка</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className={styles.section}>
          <h2>Чем это не является</h2>
          <ul className={styles.plain}>
            <li>Не CRM и не учёт сделок.</li>
            <li>Не таск-менеджер и не доска задач.</li>
            <li>Ответ клиента по ссылке — запись в ходе работы, не электронная подпись и не договор.</li>
            <li>Демонстрационные проекты помечены и не смешиваются с рабочими суммами.</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h2>Как начать</h2>
          <ol className={styles.steps}>
            <li>Создать организацию.</li>
            <li>Добавить клиента и проект.</li>
            <li>Зафиксировать исходный объём.</li>
            <li>Если нужно посмотреть на чужих цифрах, загрузить демонстрационные проекты. Они не войдут в рабочие итоги.</li>
          </ol>
          <p>
            <Link className={styles.primary} href="/signup">
              Создать организацию
            </Link>
          </p>
        </section>

        <footer className={styles.footer}>
          <p>ScopeFlow ведёт рабочую запись согласования. Это не электронная подпись.</p>
        </footer>
      </main>
    </>
  );
}

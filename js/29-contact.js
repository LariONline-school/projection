// ============================================================
// ЗВ'ЯЗОК З АВТОРОМ: ТУТ ВПИСУЙТЕ ПОШТУ  👇👇👇
// Адресу розбито на дві частини, щоб боти не знайшли її в коді:
// вона збирається лише після кліку на «Написати автору».
//
// Приклад: для lari.school@gmail.com
//     MAIL_NAME   = 'lari.school'
//     MAIL_DOMAIN = 'gmail.com'
// Лапки залишайте, міняйте лише текст між ними.
// ============================================================
const MAIL_NAME   = 'sofiyaroshko1706';   // <-- 1) усе, що ПЕРЕД знаком @
const MAIL_DOMAIN = 'gmail.com';   // <-- 2) усе, що ПІСЛЯ знака @ (наприклад, gmail.com)
// ============================================================
// Нижче нічого міняти не треба.
// ============================================================

(function () {
    const btn = document.getElementById('contact-btn');
    if (!btn) return;
    btn.addEventListener('click', function () {
        if (MAIL_NAME.indexOf('ВПИШІТЬ') === 0 || MAIL_DOMAIN.indexOf('ВПИШІТЬ') === 0) {
            btn.textContent = 'Пошту ще не вказано';
            return;
        }
        const addr = MAIL_NAME + '@' + MAIL_DOMAIN;
        const link = document.createElement('a');
        link.href = 'mailto:' + addr;
        link.textContent = addr;
        btn.replaceWith(link);
    });
})();
